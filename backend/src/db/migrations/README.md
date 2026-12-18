# Database Migrations

SQL migrations in this directory are version-controlled, sequential (`001_*.sql`, `002_*.sql`, ...), and executed transactionally by `backend/src/db/migrator.ts` (`npm run db:migrate --workspace=backend`).

- `schema_migrations` tracks applied migration versions and SHA-256 checksums.
- `vector(768)` in `001_initial_schema.sql` serves as the default dimension and is automatically aligned to `EMBEDDING_DIMENSIONS` when applied via the migration runner.
- Do not edit an already-applied migration file; create a new numbered migration instead.
