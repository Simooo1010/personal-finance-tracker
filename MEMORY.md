# Project memory

Current state only. Read with `AGENTS.md` and `instructions.md`; replace lines that are no longer true. Older checkpoints: `docs/HISTORY.md`.

## State on 2026-12-28

- **Production** runs `main`. Four stacked drafts wait for the owner: #19 (audit, spec), #20 (clean install, CI, tests), #21 (AI, OAuth and REST security), then the ledger/sandbox branch `claude/project-thread-j8oljk`. #22 (design, on `main`) is separate and may conflict in `app/dashboard/layout.tsx`.
- **Production database** has every migration in `supabase/migrations/`, the two `20261228*` ones since 2026-12-28 with the owner's approval. Functions, policies and indexes match the sandbox, and no existing row changed. The baseline still has to be marked as applied before the first `supabase db push` (step 3 in `docs/SANDBOX-BOOTSTRAP.md`).
- **Merge order:** #19, #20, #21, then the ledger branch. The database is ready for it. Vercel previews use the production database, so never save test data there.
- **Sandbox** exists (`npm run sandbox`). Its schema from the first four migrations was compared with production on 2026-12-28: columns, policies, indexes, constraints, functions and grants are identical.

## Verified on the ledger branch

Lint, types, unit tests, database tests and production build pass. In the browser on the sandbox, phone and desktop, dark and light: add, edit, delete, cancel, double tap, lost answer then retry, stale second tab, debt, transfer, wallet deletion and restore, history edit, failed load and retry, sign-up.

Not verified: a physical phone, real AI replies, the Claude/ChatGPT connector against the new grants.

## Open

- Owner: approve the merge order; confirm the wallet-deletion rule; enable leaked-password protection in Supabase Auth.
- Production has 8 open debts with no owner (`user_id` null), invisible in the app and outside every balance. The owner recalls them as shared tests. Do not touch them before the owner decides whether to delete them.
- Next in `docs/SPEC.md`: step 4 (contain feature failures), then the rest of step 5 (AI reads are still unpaginated, analytics ranges).
