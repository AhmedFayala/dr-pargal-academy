-- Cluster and database bootstrap for Dr. Pargal Academy.
-- Run as a PostgreSQL superuser against the target database before migrations:
--   psql "$DPA_MIGRATION_ADMIN_URL" -v ON_ERROR_STOP=1 -f infra/postgres/bootstrap.sql
-- Idempotent. Passwords are never stored here: set them separately with
-- ALTER ROLE in the environment that needs password authentication.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dpa_owner') THEN
    CREATE ROLE dpa_owner NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dpa_migrator') THEN
    CREATE ROLE dpa_migrator LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dpa_app') THEN
    CREATE ROLE dpa_app LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dpa_readonly') THEN
    CREATE ROLE dpa_readonly LOGIN;
  END IF;
END
$$;

-- Enforce the attributes even when a role already exists.
ALTER ROLE dpa_owner WITH NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
ALTER ROLE dpa_migrator WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
ALTER ROLE dpa_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
ALTER ROLE dpa_readonly WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;

DO $$
DECLARE
  db text := current_database();
BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', db);
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO dpa_owner, dpa_migrator, dpa_app, dpa_readonly', db);
  -- The migrator creates and owns schema objects; it does not create databases.
  EXECUTE format('GRANT CREATE, TEMPORARY ON DATABASE %I TO dpa_migrator', db);
END
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO dpa_migrator;
GRANT USAGE ON SCHEMA public TO dpa_app, dpa_readonly;
