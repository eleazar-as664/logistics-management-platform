-- The runtime role must not touch the migration history (ADR 0008).
-- Guarded: the role may not exist (other environments), and Prisma's shadow
-- database replays migrations without creating _prisma_migrations.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'logistics_app')
     AND to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE "_prisma_migrations" FROM logistics_app;
  END IF;
END
$$;
