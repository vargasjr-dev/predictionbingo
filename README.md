# Prediction Bingo

Vite builds the React site for https://bingo.vargasjr.dev. The Vercel Node.js function at `/api/boards` uses the Neon HTTP driver. Database credentials stay on the server. All bingo objects live in the `bingo` schema so other sites can use the same Postgres database.

## Development

Use Node.js 24 and npm. Run these checks without a database connection. Tests run the schema and API queries against embedded Postgres (PGlite).

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

For full-stack development, initialize a disposable Neon branch as described below. Copy `.env.example` to `.env.local`, set `DATABASE_URL` to its direct Neon connection string with TLS, and run `npx vercel dev` from the project root. The Vercel function also accepts `POSTGRES_URL` when `DATABASE_URL` is absent. Never use a `VITE_` prefix for either. Plain `npm run dev` and `npm run preview` serve only the frontend.

## Database migrations

[DB Migrate](.github/workflows/db-migrate.yml) runs on pushes to `main` that change migrations, the runner, the workflow or npm dependencies. It runs tests against embedded Postgres before applying pending SQL to Neon. The workflow also supports **Run workflow** on `main` to retry after a configuration failure. Vercel deploys independently, so check the Actions result when shipping schema changes.

The GitHub Actions `Production` job uses `DATABASE_URL` or, if absent, `POSTGRES_URL`. Configure the secret with a direct Neon connection for the schema owner targeting the same branch and database as Vercel production. GitHub cannot automatically read Vercel environment variables. Keep production credentials out of PR jobs.

For development, run `npm run db:migrate` with a disposable Neon branch URL in the shell environment. The first run initializes an empty database or adopts existing bingo tables. Legacy admin keys are retired and their contacts are separated from login identities. Existing Better Auth accounts and grants are preserved.

Add new migrations as consecutive files such as `db/migrations/003_description.sql`. Leave transaction control to the runner. A transaction-level advisory lock serializes runs, and `bingo.schema_migrations` records the filename and checksum. Changes to previously applied files fail the run. The CSV and Supabase utilities in `db/` are excluded.

If Vercel uses a separate runtime role, grant it these privileges after initialization, substituting its name for `bingo_app`.

```sql
GRANT USAGE ON SCHEMA bingo TO bingo_app;
GRANT SELECT, INSERT, UPDATE ON bingo.boards, bingo.predictions TO bingo_app;
GRANT SELECT ON bingo.public_boards TO bingo_app;
GRANT SELECT, INSERT (id, name, email, import_email, legacy_board_id, email_verified, image, created_at, updated_at),
  UPDATE (name, email, email_verified, image, updated_at) ON bingo.users TO bingo_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON bingo.sessions, bingo.accounts, bingo.verifications TO bingo_app;
```

Public reads use a view that omits email, password hashes and session data. New passwords require 8–256 characters and use salted scrypt. Unlocking returns the owner's email and a random edit token kept in tab memory. Only the token digest is stored in Postgres. An unlock replaces the previous session. A password change rotates its token. Sessions last two hours and refreshing requires unlocking again. Each board permits ten unlock attempts per five minutes. Creation and edits run from December 26 of the prior year through January 20 inclusive, in UTC.

## Restore boards at /admin

### One-time setup

1. Confirm **DB Migrate** succeeded on `main`.
2. Set `BETTER_AUTH_SECRET` in Vercel to a server-only random value generated with `openssl rand -base64 32`. Use separate secrets and databases for production and previews. Production accepts both `https://predictionbingo.vercel.app` and `https://bingo.vargasjr.dev` without a `BETTER_AUTH_URL` override. They share the same accounts, but cookies are host-only. Sign in separately on each domain. For local development or a preview set `BETTER_AUTH_URL` to its exact origin. Redeploy after changing variables.
3. Open `/admin`, choose **Create an account** and sign up with your email and a password of at least 12 characters. New accounts have no privileges. Registration does not verify email addresses. Only promote the UUID shown in your own signed-in session. Under **For the database owner**, copy the generated statement and run it in Neon.
4. Click **Check access again**. Every status, preview and import checks the current database flag. Revoke it by setting `is_admin = false` on that same row. Neither change requires signing in again.

### Recovery file

Use one UTF-8 CSV with this header and a row for every cell, including blanks. Keep exports private. The two separate legacy psql exports below have a different format.

```csv
board_id,name,email,year,board_created_at,board_updated_at,prediction_id,position,text,is_correct,created_at,updated_at
```

- Use UUIDs, ISO timestamps with a timezone, positions 0–24 and lowercase `true` or `false`. Repeat identical board metadata for all 25 cells. Quote fields containing commas, quotes or newlines. Maximum 100 boards and 1 MiB per upload.
- Only boards created during the submission window for their year are accepted. Review the source data before uploading. Preview shows names, filled counts and existing boards. Import publishes new boards read-only and skips existing board IDs. A prediction ID conflict rolls back the entire batch.
- Use a known email only if you have verified the association. Email matches are trimmed and lowercased. The importer prefers existing import contacts and only considers verified or manually promoted login accounts. Leave the field empty when unavailable. Each anonymous board then gets its own user keyed by the original board ID. Names alone never establish identity. Imported users default to non-admin and cannot sign in with an old password.
- The users table records admin access and imported board associations. Ordinary gameplay still uses individual board passwords. Only the site owner can grant admin access through Neon.

## Alternative migration with psql

The old Supabase project can still expose emails and reusable password hashes until its access is explicitly revoked. Removing the client from this repo does not change that project. The files in `supabase/` are historical source definitions. Do not apply them to Neon.

1. Verify the source and target database identities, take backups and rehearse with an isolated target. Use dedicated owner connections in psql. Keep exports outside the repository in a private directory with restrictive permissions. The CSV files contain personal data.
2. When ready to stop the old client, run `psql -X -v ON_ERROR_STOP=1 -f /path/to/db/retire-supabase.sql` against **Supabase only**. This removes anonymous and authenticated grants on both tables, the view and the legacy board functions. Check for other grants or integrations in the live project, stop service-role writers and confirm the old public API cannot read or modify boards.
3. From the private directory run `psql -X -f /path/to/db/export.sql` against **Supabase**. It writes both CSVs from one snapshot without password hashes. Record both row counts.
4. From that directory run `psql -X -f /path/to/db/import.sql` against the initialized **Neon** database as the migration owner. The transaction preserves IDs, timestamps, positions and scores. Duplicate IDs, invalid positions, missing parents or incomplete boards abort the import. Compare both counts with the export, check known board links and securely remove temporary exports.
5. Imported boards are read-only. Treat all old hashes as compromised. Restoring edit access would require independent ownership verification and a new password. No self-service recovery is included.

## Vercel rollout

Import `vargasjr-dev/predictionbingo` from the repository root with Node.js 24. Set the server variable separately for Preview and Production, using an isolated database for previews. The static build needs no credentials and cannot verify database connectivity. The Vercel configuration installs from the npm lockfile and leaves API requests outside the SPA rewrite.

In a protected preview, refresh `/`, `/rules`, `/board/<id>` and `/board/<id>/edit`. Verify a known board and all 25 cells, inspect public responses for private fields, and confirm imported boards are read-only. Configure Vercel rate limits for public board creation before launch. After verifying the production database and deployment, attach `bingo.vargasjr.dev` in Vercel Domains, set the DNS record Vercel supplies, and check HTTPS and shared links.
