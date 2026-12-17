#!/bin/sh
# Runs once, when the Postgres volume is created.
# Creates two login roles (see docs/adr/0008-database-roles.md):
#   logistics_migrator: owns the schema, runs migrations (DDL).
#   logistics_app:      used by the API at runtime, DML only.
# No `set -u` here: the official entrypoint may source this file instead of executing it,
# and that option would leak into the entrypoint. ON_ERROR_STOP makes psql fail fast.

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v db_name="$POSTGRES_DB" \
  -v migrator_password="$DB_MIGRATOR_PASSWORD" \
  -v app_password="$DB_APP_PASSWORD" <<'EOSQL'
-- CREATEDB is needed only for the shadow database of `prisma migrate dev` (local development).
CREATE ROLE logistics_migrator LOGIN CREATEDB PASSWORD :'migrator_password';
CREATE ROLE logistics_app LOGIN PASSWORD :'app_password';

REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db_name" TO logistics_migrator, logistics_app;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO logistics_migrator;
GRANT USAGE ON SCHEMA public TO logistics_app;

-- Every table and sequence the migrator creates is usable by the app for DML only.
-- Append-only tables (audit_log, delivery_events) revoke UPDATE/DELETE in their own migration.
ALTER DEFAULT PRIVILEGES FOR ROLE logistics_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO logistics_app;
ALTER DEFAULT PRIVILEGES FOR ROLE logistics_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO logistics_app;
EOSQL
