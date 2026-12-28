# Sandbox and database releases

## Sandbox

`npm run sandbox` starts Postgres, Supabase Auth and the REST API in Docker, on this computer only (`127.0.0.1:54321` and `54322`), applies `supabase/migrations/` and creates two users with invented data: `anna@sandbox.test` and `bruno@sandbox.test`, password `sandbox-password`. It never contacts a hosted project, and its keys are public throwaways.

`npm run sandbox:dev` and `npm run test:db` pass the sandbox address to the command they run, so a `.env.local` that points to production is ignored. AI replies are off. Sign-ups are confirmed at once; no email is sent. Image versions are pinned in `supabase/sandbox/compose.yml`.

In a Claude Code cloud session Docker is installed but stopped: `nohup dockerd >/tmp/dockerd.log 2>&1 &`.

## Release a migration to production

Each release needs the owner's explicit approval. Take a backup first (Supabase dashboard, Database, Backups; on the free plan `npx supabase db dump`).

1. `npm run sandbox:reset && npm run test:db` on the exact commit.
2. `npx supabase link --project-ref aedoncqvypsrksnqiwgh`.
3. Once only: `npx supabase migration repair --status applied 20260624000000`. The baseline describes tables that production already has, so it must be marked as applied and never run there.
4. `npx supabase db push --dry-run` must list only the new files. Then `npx supabase db push`.
5. Deploy the code that needs them. Check sign-in, one read and the history page.

### The 2026-12-28 migrations

Applied to production on 2026-12-28 through the Supabase connector. It records its own timestamp, so the files were renamed to match; after using it, always do the same. Neither changes existing rows. The previous version of the app keeps working with both applied, so rolling back the app needs no database change.

- `20261228204542_harden_access_and_indexes.sql`: signed-out access removed, two unused AI write functions no longer callable, faster ownership checks, missing indexes. To give back a function: `GRANT EXECUTE ON FUNCTION ... TO authenticated`.
- `20261228210309_ledger_functions.sql`: adds the functions the new app saves with. To remove them, first roll back the app.

## Representative performance fixtures

- Use a deterministic synthetic generator with recorded seed and timezone. Use small and above-row-cap histories, such as 50 rows and at least twice the verified local API cap for one user. Add a smaller second-user ledger for isolation. Include income, expenses, multiple wallets, balanced transfers, open and completed debts, same-timestamp rows around page boundaries, and dates spread over months. Use the app's existing title encoding. Compute independent expected counts and totals for each fixture, and verify balances and analytics against them before comparing timings.
- Use production-mode builds from the baseline and candidate commits. Keep device, browser, dataset, route sequence, app/backend placement, throttling, timezone, and tracing method fixed. Measure cold login/deep-link load separately from warm navigation through Home, Transactions, Debts, Wallets, and Analytics. Record the route timing boundary (user action to correct ledger content), run count, median and tail (for example p95 from 30 or more runs), long tasks, render work, request counts, and transferred bytes. Separate optional AI traffic and redact headers, tokens, and record contents from retained traces.
- Flag missing rows, stale totals and retries. A truncated response can look faster while returning incorrect results. Report local timing as local evidence and mobile emulation separately from physical-device results. Hosted latency and quotas can differ. Derive budgets only after repeatable measurements and correctness checks exist. The fixture sizes above are proposed test conditions, and this document supplies no measured baseline.
