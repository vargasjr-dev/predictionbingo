# Prediction Bingo

React and Vite serve the frontend. Supabase stores boards and predictions and runs the database functions used for edits. The target production URL is https://bingo.vargasjr.dev.

## Local development

Use Node.js 24 and npm. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and public browser key from the same project. Use a development project for write tests. Vite bundles both values into the browser app. Never use a service role or secret key.

```sh
npm ci
npm run dev
```

Open http://localhost:8080. To check a production build locally, run the following commands.

```sh
npm run lint
npx tsc --noEmit -p tsconfig.app.json
npm run build
npm run preview
```

## Before public launch

- Confirm control of the Supabase project listed in `supabase/config.toml`. Compare its migration history with `supabase/migrations` and back up existing data. Vercel only builds the frontend. A new Supabase project needs both the schema and a separate data transfer to retain boards and links.
- **Resolve board privacy and edit authorization before launch.** The current client reads all columns from `bingo_boards`, including emails and password hashes. The migrations allow public reads and edit functions accept the stored hash. Move password verification to the server, restrict public reads to safe columns, and update the client together. Verify anonymous clients cannot retrieve sensitive fields or make unauthorized edits. The existing public view alone does not restrict the base table.
- Confirm the intended season. The UI defaults to 2026 and disables later years. The database has a January 20 edit cutoff.

## Vercel

1. Import `vargasjr-dev/predictionbingo` with the repository root as the project root. Use Node.js 24. The checked-in `vercel.json` runs `npm ci` and `npm run build`, serves `dist`, and routes direct links back to React Router.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for Production. Configure Preview separately with a test project. Redeploy after changing either value.
3. Verify a protected preview. Load and refresh `/`, `/rules`, `/board/<existing-id>`, and `/board/<existing-id>/edit`. Confirm a known board loads with its predictions and that JS, CSS and the favicon load as static files. Test password checks on a disposable board in an unlocked year.
4. After the launch checks pass, deploy the reviewed branch to Production. Add `bingo.vargasjr.dev` in the Vercel project's Domains settings. At the DNS provider for `vargasjr.dev`, set the `bingo` record to the exact target Vercel displays. Verify HTTPS, direct links and shared board URLs on the custom domain.
