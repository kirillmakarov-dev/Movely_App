#!/bin/sh
# Only runs on the first start of an empty PostgreSQL volume.
set -eu
psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv owner_password MIGRATION_PASSWORD
\getenv runtime_password WEB_DB_PASSWORD
CREATE ROLE movely_owner LOGIN PASSWORD :'owner_password';
CREATE ROLE movely_web LOGIN PASSWORD :'runtime_password';
REVOKE ALL ON DATABASE movely FROM PUBLIC;
GRANT CONNECT ON DATABASE movely TO movely_web, movely_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO movely_owner;
GRANT USAGE ON SCHEMA public TO movely_web;
ALTER DEFAULT PRIVILEGES FOR ROLE movely_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO movely_web;
ALTER DEFAULT PRIVILEGES FOR ROLE movely_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO movely_web;
SQL
