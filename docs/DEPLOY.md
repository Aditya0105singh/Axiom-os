# Deploying AXIOM OS

One Next.js app on Vercel and one Postgres database on Neon. There's nothing else to run: no workers and no queue.

## What happens on each deploy

- **Build:** `vercel.json` runs `npm run db:ensure && npm run build`.
  - `db:ensure` applies pending SQL migrations from `drizzle/`.
  - It seeds the dataset **only if the database is empty**, so a redeploy never wipes a running demo.
- **Cron:** Vercel Cron calls `GET /api/cron/reset` daily at 19:30 UTC (01:00 IST) with `Authorization: Bearer $CRON_SECRET`.
  - The reset re-seeds the shared database with timestamps anchored to that moment, and removes visitor sandboxes idle for more than 24 hours.
  - It runs in one transaction, so visitors never see empty tables.
  - Benchmark results survive the reset.
- **Rate limits:** stored in the `rate_limits` table, so they hold across serverless instances (see `src/server/security/rate-limit.ts`).
  - Limits are per client IP for sign-in, objectives, runs, approvals, challenges, benchmark runs, resets and the APIs.
  - Resets are also limited globally to 1 per 20 s.
- **Benchmarks and challenges:** run in throwaway in-memory PGlite databases inside the function.
  - `next.config.ts` adds the `drizzle/` migrations and PGlite's `.wasm`/`.data` files to the serverless bundle.

## Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | Required | Value |
|---|---|---|
| `DATABASE_URL` | yes | Neon **pooled** connection string (host contains `-pooler`), with `sslmode=require` |
| `DATABASE_URL_UNPOOLED` | yes | Neon **direct** connection string; visitor sandboxes need it (the Neon integration sets it) |
| `SESSION_SECRET` | yes | random string, 32+ characters (signs session cookies) |
| `PASSPORT_SIGNING_KEY` | yes | Ed25519 private key that signs Intent Passports (see `.env.example` for how to generate one) |
| `CRON_SECRET` | yes | random string; Vercel sends it to the cron route automatically |
| `GEMINI_API_KEY` | no | enables the optional language-model fallback; rules always run first |
| `GEMINI_MODEL` | no | defaults to `gemini-2.5-flash` |
| `DB_POOL_MAX` | no | Postgres connections per function instance (default 5) |

To generate a secret, run:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## First deploy

1. **Push** the repository to GitHub.
2. **Create a Neon project** (region close to Mumbai, e.g. AWS ap-south-1) and copy the pooled connection string.
   - Alternative: add Neon from the Vercel Marketplace (Storage tab), which sets `DATABASE_URL` for you.
3. **Import the repository in Vercel** (framework: Next.js).
   - Add the environment variables above.
   - Deploy. The build log should show `✓ migrations applied; empty database seeded`.
4. **Fill in the benchmark numbers** shown on the landing page and in the Evaluation Lab. Do this once, after the deploy is live:

   ```powershell
   $env:RUN_BENCH=1; $env:BASE_URL="https://<your-app>.vercel.app"; npx playwright test benchmark
   ```

   Or sign in and click **Run full benchmark** in the Evaluation Lab.
5. **Run the smoke tests** against the live URL. They're read-only and safe on the shared demo:

   ```powershell
   $env:BASE_URL="https://<your-app>.vercel.app"; npx playwright test
   ```

## Rehearsing production locally

Production uses postgres-js against a real Postgres. You can rehearse without Docker: `@electric-sql/pglite-socket` serves PGlite over the Postgres wire protocol.

```powershell
npx pglite-server -p 54329 -m 20
```

```powershell
$env:DATABASE_URL="postgres://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable"; $env:DB_POOL_MAX=1; npm run db:ensure; npx next build; npx next start -p 3200
```

The shim runs every client connection on one PGlite backend, so set `DB_POOL_MAX=1` with it. Real Postgres and Neon don't need this. `scripts/rehearse-reset.ts` checks that readers keep seeing data during a reset.

## Smoke tests

`npm run test:e2e` runs `e2e/smoke.spec.ts` with the installed Microsoft Edge (`PW_CHANNEL=msedge`, the default). It needs no browser download. In CI, run `npx playwright install chromium` and set `PW_CHANNEL=chromium`.
