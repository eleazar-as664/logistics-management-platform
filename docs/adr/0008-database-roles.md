# 0008. Usuarios de base de datos separados para migraciones y para la app

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Si la API se conecta con un usuario que puede hacer DDL o borrar cualquier tabla, una inyección SQL o un bug puede alterar el esquema o borrar la auditoría.

## Opciones consideradas

1. **Un solo usuario superusuario.** Lo más simple; ninguna protección.
2. **Dos usuarios: migrador y app.** `logistics_migrator` es dueño del esquema y corre las migraciones; `logistics_app` solo tiene DML.

## Decisión

Dos usuarios, creados por `infra/postgres/init/01-roles.sh` al inicializar el volumen:

- `logistics_migrator`: dueño del esquema `public`, con `CREATEDB` solo para la base sombra de `prisma migrate dev` en desarrollo.
- `logistics_app`: `SELECT, INSERT, UPDATE, DELETE` por privilegios por defecto sobre lo que cree el migrador.
- Las tablas append-only (`audit_log`, `delivery_events`) revocan `UPDATE` y `DELETE` a `logistics_app` en su propia migración, además de un trigger que rechaza cambios.

## Consecuencias

- La API no puede alterar el esquema ni reescribir la auditoría.
- Hay dos URLs de conexión (`DATABASE_URL` y `MIGRATION_DATABASE_URL`).
- El script corre solo al crear el volumen: cambiar contraseñas exige `docker compose down -v` en desarrollo o un `ALTER ROLE` manual.
