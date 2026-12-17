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
- La versión de Prisma se fija al instalarlo en el paso 2; Prisma 7 cambió la configuración (archivo `prisma.config.ts` y adaptadores de driver), lo que se valida en ese momento.
