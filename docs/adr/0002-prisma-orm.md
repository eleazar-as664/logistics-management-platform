# 0002. Prisma como ORM, con SQL crudo para lo crítico

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Necesitamos migraciones versionadas, tipos generados a partir del esquema y control fino sobre SQL en los puntos de concurrencia (updates condicionales, `FOR UPDATE SKIP LOCKED`, índices parciales, `CHECK`, triggers, vistas materializadas).

## Opciones consideradas

1. **TypeORM.** Integración clásica con NestJS y decoradores en entidades. Tipado de consultas más débil, historial de bugs en migraciones automáticas y entidades que mezclan dominio con persistencia.
2. **Drizzle.** SQL tipado muy cercano a SQL y buen soporte de Postgres. Ecosistema de migraciones y herramientas más joven; menos reconocible en entrevistas.
3. **Prisma.** Esquema declarativo, cliente totalmente tipado, migraciones con historial en SQL. No expresa en el esquema índices parciales, `CHECK`, triggers ni vistas materializadas; no tiene bloqueo optimista nativo.

## Decisión

Prisma. Las piezas que el esquema no expresa se escriben a mano en el SQL de la migración (`prisma migrate dev --create-only`). El bloqueo optimista se implementa con `updateMany` filtrando por `version` y revisando `count`. Las consultas de concurrencia usan `$queryRaw` con plantillas parametrizadas; `$queryRawUnsafe` está prohibido.

## Consecuencias

- Tipos de punta a punta y migraciones revisables como SQL.
- Hay que recordar que el SQL editado a mano es parte del esquema: cada migración se prueba contra Postgres real (Testcontainers).

## Actualización (2026-12-16, paso 2): Prisma 7 en la práctica

- **Configuración:** `apps/api/prisma.config.ts`. Prisma 7 no carga `.env` por sí mismo: el archivo lo carga con `dotenv` desde la raíz del repo. Las migraciones usan `MIGRATION_DATABASE_URL` (rol migrador, ADR 0008); la app usa `DATABASE_URL`.
- **Cliente:** generador `prisma-client` en ESM con extensión `.js` en los imports, generado en `src/generated/prisma` (no se versiona; lo crea el `postinstall`). Se conecta con el adaptador `@prisma/adapter-pg`. `migrate dev` ya no genera el cliente: hay que correr `prisma generate`.
- **Índices parciales:** el preview `partialIndexes` permite declararlos en el esquema (`where: raw("ended_at IS NULL")`), así que Prisma los conoce y no intenta borrarlos. Solo los `CHECK` se escriben a mano; se comprobó que `migrate dev` no genera cambios para ellos.
- **IDs:** `uuid(7)`, ordenados por tiempo: mejor localidad en los índices B-tree que UUID v4.
- **Estados:** `status` es un enum de Postgres (`delivery_status`), que ya restringe los valores; los `CHECK` cubren lo que el enum no puede (motivo obligatorio, timestamp de cada estado).
- **Vulnerabilidad de una dependencia:** `@prisma/config` 7.10.1 fija `effect@3.20.0`, afectado por un ReDoS (≤3.22.0). Se fuerza `effect@3.22.6` (misma versión mayor) con `overrides` en el `package.json` raíz. Solo lo usa el CLI al leer la configuración. Quitar el override cuando Prisma publique una versión corregida.
- **Migración ya aplicada:** nunca se edita. El permiso de la app sobre `_prisma_migrations` se revocó en una migración nueva, no modificando `init`.
