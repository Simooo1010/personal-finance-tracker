# How the app fits together

Last checked against the code: 2026-12-28. Commands are in [README.md](README.md).

## Stack

TypeScript strict, Next.js 16 App Router (read `node_modules/next/dist/docs/` before writing Next code), React 19,
Tailwind 4, Supabase (Postgres, Auth, row-level security), Vitest, Vercel. Optional AI through Groq.

## Map

| Path | Holds |
| --- | --- |
| `app/dashboard/*` | the screens, all client components |
| `app/api/ai/*` | in-app AI (Groq) |
| `app/api/mcp`, `app/api/v1/*`, `app/api/oauth/*` | read-only access for Claude and ChatGPT, with its own OAuth server |
| `proxy.ts` | refreshes the session cookie, redirects signed-out users |
| `components/*Context.tsx` | loaded wallets and movements, shared by the screens |
| `components/OperationContext.tsx`, `OperationForm.tsx` | the one sheet that adds and edits every movement, debt and transfer; open it with `useOperation()` |
| `components/Sheet.tsx`, `ToastContext.tsx`, `ConfirmButton.tsx`, `MovementRow.tsx`, `WalletTank.tsx`, `Liquid.tsx` | shared interface parts, see [the design system](docs/DESIGN-SYSTEM.md) |
| `lib/analytics.ts`, `lib/level.ts`, `lib/calc.ts` | pure calculations behind Analisi, the water level and the keypad |
| `lib/ledger/` | every change to movements, transfers, debts and wallet deletion |
| `lib/transactions.ts` | reads wallet and debt data out of titles, computes balances |
| `lib/wallets.ts` | reads, creates and renames wallets |
| `lib/ai-data/` | read-only data layer for AI clients |
| `lib/oauth/` | authorization server, allowlist, token checks |
| `supabase/migrations/` | the database, in order |
| `supabase/sandbox/`, `scripts/sandbox.mjs` | disposable local backend |
| `tests/`, `tests/db/` | unit tests; database tests on the sandbox |

## How a change is saved

1. A screen builds the action with a pure function from `lib/ledger/actions.ts` (`addMovement`, `editTransfer`, ...).
2. `useLedgerAction().run(() => commit(action, message))` keeps the form open and shows the message if it fails.
   `commit` comes from `useCommit()`: it saves, updates the open screens and shows a toast whose “Annulla” saves the inverse action.
3. `lib/ledger/client.ts` calls one database function. A retry after a lost answer reuses the same request id, so it is never saved twice.
4. `ledger_write` checks the rows are still as the user saw them, then saves movements and history entry together or not at all.
   `ledger_delete_wallet` and `ledger_restore_to` work the same way. All run with the caller's own rights, so row-level security decides.

New kind of change: add a builder in `actions.ts`, allow its type and row counts in a **new** migration, teach
`private.revert_action` to undo it, add a case to `tests/db/ledger.test.ts`. Never write to `transactions` from a component.

## Things that surprise

- **The title carries data.** `Spesa [busta]` is in wallet `busta`; `[busta-transfer]` is half of a transfer;
  `[DEBT:{json}] [busta]` is a debt. There is no wallet column. The same tag rule exists in `lib/transactions.ts` and in
  `private.wallet_slug`; a database test keeps them equal.
- **No tag means the default wallet**, the first by position, creation date, id.
- **Money lent (`to_me`) is an expense** until settled; money borrowed (`by_me`) is income.
- **A transfer is two rows** with the same date and amount. Some old ones have only the first.
- **Deleting a wallet deletes its movements**, including its half of transfers. Other balances do not move. The history can undo it.
- **History payloads are a stored format.** Old entries must stay restorable, so do not change their shape.
- **AI clients only read.** The service-role key is only for `oauth_*` tables.
- `finance_db_changed` and `finance_history_change` are the window events that make screens reload.

Known gaps are listed in [docs/AUDIT.md](docs/AUDIT.md), current state in [MEMORY.md](MEMORY.md).
