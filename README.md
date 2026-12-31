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

For full-stack development, initialize a disposable Neon branch as described below. Copy `.env.example` to `.env.local`, set `DATABASE_URL` to its direct Neon connection string with TLS, and run `npx vercel dev` from the project root. Never prefix `DATABASE_URL` with `VITE_`. Plain `npm run dev` and `npm run preview` serve only the frontend.

## Database schema

Edit [data/schema.ts](data/schema.ts) for database changes. [DB Push](.github/workflows/db-push.yml) runs on merges to `main` that change the schema, Drizzle config, push script, database URL helper, workflow or npm dependencies. After testing against embedded Postgres, it runs `npm run db:push` using Drizzle Kit’s `pushSchema` in a transaction scoped to the `bingo` schema. Vercel deploys independently. Check the Actions result and use **Run workflow** on `main` to retry.

Both Vercel and the GitHub Actions `Production` job require `DATABASE_URL`. Configure the Actions secret with a direct Neon connection for the schema owner targeting the same branch and database as Vercel production. GitHub cannot automatically read Vercel environment variables.

For local development use Node 24 and run `npm run db:push` with a disposable Neon branch URL in the shell environment. The push stops on data loss warnings or a legacy `admin_key_hash` column. Legacy contacts must be separated from login identities and key-based grants retired before enabling Better Auth on such a database.

If Vercel uses a separate runtime role, grant it these privileges after initialization, substituting its name for `bingo_app`.

```sql
GRANT USAGE ON SCHEMA bingo TO bingo_app;
GRANT SELECT, INSERT, DELETE ON bingo.service_accounts TO bingo_app;
GRANT SELECT, INSERT, UPDATE ON bingo.boards, bingo.predictions, bingo.season_locks TO bingo_app;
GRANT SELECT ON bingo.public_boards TO bingo_app;
GRANT SELECT, INSERT (id, name, email, import_email, legacy_board_id, email_verified, image, created_at, updated_at),
  UPDATE (name, email, email_verified, image, updated_at) ON bingo.users TO bingo_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON bingo.sessions, bingo.accounts, bingo.verifications TO bingo_app;
```

Signed-in players can find linked boards and scores under **Profile → My boards**. During the submission window, the home page and profile open the same board as the service API for that account and season. The server checks ownership from the Better Auth session on each save. Anonymous password boards stay separate. Closed and fully filled boards offer Twitter and Copy link. Ungraded boards invite others to play. Graded boards round the tweet score down while retaining the exact score in the PNG.

### Checking a share preview

Open Share to check the draft and public card before posting. Both sharing options use the same link. The page at `/share/<id>?v=…` serves large-image metadata to every client. Browsers continue to the interactive board. A change to card content gives the page and PNG fresh URLs. Links always show the live board.

Expand the status below the image to troubleshoot. It checks the public page without credentials, verifies the card type, title and image URLs, and checks that the PNG loads at 1600 × 800. This does not test access from X’s own network. Paste the copied URL in a fresh X composer to see what X renders. Web intents cannot attach files. If necessary, use the PNG download inside the status section and attach the file as a photo.

Public reads use a view that omits email, password hashes and session data. New passwords require 8–256 characters and use salted scrypt. Unlocking returns the owner's email and a random edit token kept in tab memory. Only the token digest is stored in Postgres. An unlock replaces the previous session. A password change rotates its token. Sessions last two hours and refreshing requires unlocking again. Each board permits ten unlock attempts per five minutes. Creation and edits open December 26 of the prior year. Under **Admin → Board lock date**, choose a board year and save its last editable UTC day. The default is January 11 for 2027 and January 20 for other seasons. Overrides are stored in `bingo.season_locks` and can run through December 25 before the next season opens. The server checks the date on every write. The browser refreshes it every minute.

## Service accounts

Sign in and choose **Profile** from the avatar menu to manage up to three service accounts. Each account has a generated avatar and an editable name suggestion. Save its API key when it appears. The database stores a SHA-256 digest and a six-character suffix. To replace a lost key, revoke its service account and create another.

Use `GET /api/service-accounts` with an `Authorization: Bearer <key>` header over HTTPS to verify the service identity. A valid key returns its ID, name and avatar seed. Invalid or revoked keys return HTTP 401. Managing keys requires the owner's Better Auth session.

### Board API

The [public OpenAPI schema](https://bingo.vargasjr.dev/openapi.json) covers service identity and owner operations. It omits admin routes.

Send the same bearer header on every request. A browser session alone cannot authorize these routes. All keys, including existing keys, inherit the owner's current board access. Review outstanding keys before promoting a user.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/service/boards` | Array of the owner's linked boards across all years |
| GET | `/api/service/boards/{id}` | One linked board by UUID |
| PUT | `/api/service/predictions/{position}` | Add or replace one prediction on the owner's current board |
| DELETE | `/api/service/predictions/{position}` | Clear that prediction and reset its score |
| GET | `/api/service/admin/boards?year=2027` | All boards for the required four-digit year (2026 or later), including unlinked boards |
| GET | `/api/service/admin/boards/{id}` | Any board by UUID |
| PATCH | `/api/service/admin/predictions/{id}` | Set one prediction's score by prediction UUID |

The three admin routes require a service account whose owner currently has `is_admin`. The four owner operations always use `boards.user_id`, even for admins. Password-only boards without a user link are excluded. Names and contact emails never establish ownership.

Reads return the public board fields with ordered predictions including `id`, `position`, `text`, `notes`, `board_id`, `score`, `is_correct`, `rationale` and `sourceUrl`. Only full credit sets `is_correct`.

### Grade a prediction

Send the admin PATCH request with `Content-Type: application/json`. Each grade requires a numeric score (0, 0.5 or 1) and a public rationale (1–5,000 characters after trimming). Include an HTTP or HTTPS source link when available (up to 2,048 characters). Use only links suitable for public sharing.

```json
{
  "score": 0.5,
  "rationale": "The bill passed the House, but the Senate never voted on it.",
  "sourceUrl": "https://www.congress.gov/"
}
```

The response contains `id`, `board_id`, `score`, `rationale` and `sourceUrl`. Regrading replaces the explanation and clears the previous link if omitted. Changing or clearing prediction text resets its grade and evidence. A zero with a rationale is incorrect. A zero without one is neutral because the original schema did not distinguish ungraded cells from misses. Older full and half grades retain their scores.

Invalid input returns 400, missing or invalid credentials 401, insufficient admin privileges 403 and missing or out-of-scope records 404. Run DB Push before enabling scoring to add half credit and refresh the public board view.

### Write predictions

The server selects the owner from the key and the season from the UTC submission window. By default the 2027 window opens December 26, 2026 and closes at 00:00 UTC January 12, 2027. See the board year on the home page for the configured last editable day. Even keys owned by admins cannot choose another user or season.

Positions run from 0 (top left) to 24 (bottom right). PUT requires `text` (1–5000 characters after trimming) and accepts optional public `notes` (up to 5000 characters after trimming). Null or blank notes clear the field. Omitted notes are preserved for identical text and cleared on replacement or deletion. Notes alone never change a grade.

Open the prediction editor on mobile or use the notebook icon on desktop to add context and source URLs. Viewers can expand Notes on predictions that have them.

The first PUT creates a public board named after the user with 25 cells. Subsequent writes reuse the board and cell IDs. Changing the text clears the previous grade. DELETE takes no body and returns 404 if no board exists. Both methods return the saved cell.

```sh
curl -X PUT https://bingo.vargasjr.dev/api/service/predictions/0 \
  -H "Authorization: Bearer $BINGO_SERVICE_ACCOUNT_KEY" \
  -H "Content-Type: application/json" -d '{"text":"A rookie wins the championship"}'

curl -X DELETE https://bingo.vargasjr.dev/api/service/predictions/0 \
  -H "Authorization: Bearer $BINGO_SERVICE_ACCOUNT_KEY"
```

Run DB Push before enabling writes. A partial unique index allows one linked board per user per season starting in 2027. Earlier imports and unlinked boards are unaffected.

## Restore boards at /admin

### One-time setup

1. Confirm **DB Push** succeeded on `main`.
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

The old Supabase project can still expose emails and reusable password hashes until its access is explicitly revoked. Removing the client from this repo does not change that project. The [Lovable source definitions](https://github.com/vargasjr-dev/predictionbingo/tree/ca759e16108fd305bcbef6f6333f95edde30b9f7/supabase) are archived in Git history. The one-time psql utilities in `scripts/legacy/` never run in DB Push.

1. Verify the source and target database identities, take backups and rehearse with an isolated target. Use dedicated owner connections in psql. Keep exports outside the repository in a private directory with restrictive permissions. The CSV files contain personal data.
2. When ready to stop the old client, run `psql -X -v ON_ERROR_STOP=1 -f /path/to/scripts/legacy/retire-supabase.sql` against **Supabase only**. This removes anonymous and authenticated grants on both tables, the view and the legacy board functions. Check for other grants or integrations in the live project, stop service-role writers and confirm the old public API cannot read or modify boards.
3. From the private directory run `psql -X -f /path/to/scripts/legacy/export.sql` against **Supabase**. It writes both CSVs from one snapshot without password hashes. Record both row counts.
4. From that directory run `psql -X -f /path/to/scripts/legacy/import.sql` against the initialized **Neon** database as the migration owner. The transaction preserves IDs, timestamps, positions and scores. Duplicate IDs, invalid positions, missing parents or incomplete boards abort the import. Compare both counts with the export, check known board links and securely remove temporary exports.
5. Imported boards are read-only. Treat all old hashes as compromised. Restoring edit access would require independent ownership verification and a new password. No self-service recovery is included.

## Vercel rollout

Import `vargasjr-dev/predictionbingo` from the repository root with Node.js 24. Set the server variable separately for Preview and Production, using an isolated database for previews. The static build needs no credentials and cannot verify database connectivity. The Vercel configuration installs from the npm lockfile and leaves API requests outside the SPA rewrite.

In a protected preview, refresh `/`, `/rules`, `/board/<id>` and `/board/<id>/edit`. Verify a known board and all 25 cells, inspect public responses for private fields, and confirm closed seasons are read-only. Configure Vercel rate limits for public board creation before launch. After verifying the production database and deployment, attach `bingo.vargasjr.dev` in Vercel Domains, set the DNS record Vercel supplies, and check HTTPS and shared links.
