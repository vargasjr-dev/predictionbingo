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

## Database setup

Apply `db/schema.sql` once as the migration owner in the chosen database. It creates a fresh schema and stops on a name collision. Use a dedicated runtime role with no access to other apps' private data. After creating the role, grant it the following privileges, substituting its name for `bingo_app`.

```sql
GRANT USAGE ON SCHEMA bingo TO bingo_app;
GRANT SELECT, INSERT, UPDATE ON bingo.boards, bingo.predictions TO bingo_app;
GRANT SELECT ON bingo.public_boards TO bingo_app;
```

Public reads use a view that omits email, password hashes and session data. New passwords require 8–256 characters and use salted scrypt. Unlocking returns the owner's email and a random edit token kept in tab memory. Only the token digest is stored in Postgres. An unlock replaces the previous session. A password change rotates its token. Sessions last two hours and refreshing requires unlocking again. Each board permits ten unlock attempts per five minutes. Creation and edits run from December 26 of the prior year through January 20 inclusive, in UTC.

## Moving existing data

The old Supabase project can still expose emails and reusable password hashes until its access is explicitly revoked. Removing the client from this repo does not change that project. The files in `supabase/` are historical source definitions. Do not apply them to Neon.

1. Verify the source and target database identities, take backups and rehearse with an isolated target. Use dedicated owner connections in psql. Keep exports outside the repository in a private directory with restrictive permissions. The CSV files contain personal data.
2. When ready to stop the old client, run `psql -X -v ON_ERROR_STOP=1 -f /path/to/db/retire-supabase.sql` against **Supabase only**. This removes anonymous and authenticated grants on both tables, the view and the legacy board functions. Check for other grants or integrations in the live project, stop service-role writers and confirm the old public API cannot read or modify boards.
3. From the private directory run `psql -X -f /path/to/db/export.sql` against **Supabase**. It writes both CSVs from one snapshot without password hashes. Record both row counts.
4. From that directory run `psql -X -f /path/to/db/import.sql` against the initialized **Neon** database as the migration owner. The transaction preserves IDs, timestamps, positions and scores. Duplicate IDs, invalid positions, missing parents or incomplete boards abort the import. Compare both counts with the export, check known board links and securely remove temporary exports.
5. Imported boards are read-only. Treat all old hashes as compromised. Restoring edit access would require independent ownership verification and a new password. No self-service recovery is included.

## Vercel rollout

Import `vargasjr-dev/predictionbingo` from the repository root with Node.js 24. Set the server variable separately for Preview and Production, using an isolated database for previews. The static build needs no credentials and cannot verify database connectivity. The Vercel configuration installs from the npm lockfile and leaves API requests outside the SPA rewrite.

In a protected preview, refresh `/`, `/rules`, `/board/<id>` and `/board/<id>/edit`. Verify a known board and all 25 cells, inspect public responses for private fields, and confirm imported boards are read-only. Configure Vercel rate limits for public board creation before launch. After verifying the production database and deployment, attach `bingo.vargasjr.dev` in Vercel Domains, set the DNS record Vercel supplies, and check HTTPS and shared links.
