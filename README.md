# Personal finance tracker

Income, expenses, wallets, transfers and debts, in Italian. Next.js on Vercel, data in Supabase.

## Work on it

```bash
npm ci
npm run sandbox       # local database with test users (needs Docker)
npm run sandbox:dev   # the app at http://localhost:3000, on that database
```

Sign in as `anna@sandbox.test` / `sandbox-password`. Nothing here touches real data.

| Command | What it does |
| --- | --- |
| `npm run verify` | lint, type check and unit tests |
| `npm run test:db` | tests the database functions and access rules on the sandbox |
| `npm run build` | production build |
| `npm run sandbox:reset` / `sandbox:down` | rebuild / delete the sandbox |
| `npm run dev` | the app on whatever `.env.local` points to (may be real data) |

Where things are and how they fit: [ONBOARDING.md](ONBOARDING.md). Rules for agents: [AGENTS.md](AGENTS.md).

## Database changes

Every change is a file in `supabase/migrations/`, named `<14-digit UTC timestamp>_<name>.sql`.
Never edit a file that production has applied: add a new one. `npm run sandbox` applies new files,
`npm run sandbox:reset` proves the whole set still builds from nothing. Applying to production needs
the owner's approval and happens before deploying code that depends on it. See
[docs/SANDBOX-BOOTSTRAP.md](docs/SANDBOX-BOOTSTRAP.md).

## Environment variables

Only needed to run against a hosted project. Copy `.env.example` to `.env.local` (git-ignored):

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...

# AI features (Groq Cloud — https://console.groq.com/keys)
GROQ_API_KEY=gsk_...
# Optional. Defaults to openai/gpt-oss-120b.
GROQ_MODEL=openai/gpt-oss-120b

# Required for the Claude/ChatGPT integration below. Find it in your
# Supabase project's API settings (it's free — no paid tier needed). Never
# expose this to the browser; it's only used server-side.
SUPABASE_SERVICE_ROLE_KEY=...
# Optional. Only needed if requests arrive with proxy headers your
# deployment doesn't set (auto-detected on Vercel).
# NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
# Optional. Accounts allowed to use the Claude/ChatGPT integration
# (comma-separated). Defaults to smndiraimondo@gmail.com.
# MCP_ALLOWED_EMAILS=smndiraimondo@gmail.com
```

The in-app AI analysis and chat routes enforce the server-side `MCP_ALLOWED_EMAILS`
allowlist. The owner account remains the default when it is unset. For an
authenticated, allowlisted request, these routes return `{ "enabled": false }` when `GROQ_API_KEY`
is missing, so the rest of the app keeps working without it.

## Connecting Claude / ChatGPT to your data (read-only)

The `oauth_*` tables come with the migrations. Deploy
with `SUPABASE_SERVICE_ROLE_KEY` set. This exposes wallets, transactions, and a
financial summary to external AI clients, read-only, gated behind an OAuth
login/consent step — no other user can ever see your data, and the AI can't
write anything back.

**Claude (Desktop or claude.ai):** Settings → Connectors → Add custom connector,
paste `https://your-app.vercel.app/api/mcp` as the URL. Claude will register
itself, redirect you to log in and approve access, and then be able to read all
of your data through these tools (all read-only):

- Money: `list_wallets`, `get_wallet`, `list_transactions`, `search_transactions`,
  `get_transaction`, `get_financial_summary`, `get_period_stats`,
  `get_spending_breakdown`, `get_monthly_cashflow`, `list_debts`, `list_transfers`
- In-app assistant: `list_chat_sessions`, `get_chat_messages`,
  `search_chat_messages`, `get_ai_memory`, `get_ai_analysis`
- History: `list_action_log` (undo/redo payloads only with `include_payload`)
- Generic: `describe_data` + `query_data` (filters, sorting, pagination over the
  tables above)

Read-only is enforced in layers: Supabase RLS keeps each user to their own rows,
AI code only ever receives a wrapper (`lib/ai-data/readonly.ts`) that exposes
`select` on an allowlist of user tables (no insert/update/delete/rpc, and the
`oauth_*` tables are unreachable), every tool carries `readOnlyHint`, and the
OAuth scope is `read`. ChatGPT (REST) currently exposes only wallets,
transactions, and the summary.

**Only allowlisted accounts can connect.** The integration serves only the
account(s) listed in `MCP_ALLOWED_EMAILS` (comma-separated, case-insensitive
exact match; defaults to `smndiraimondo@gmail.com` when unset). Any other
account is refused at the consent step (403) and any existing token whose
Supabase user is not allowlisted is rejected (401). On top of RLS, every query
the AI runs is additionally filtered by the authenticated user's id
(`user_id = <you>`), so rows of other users are never returned even if a
database policy is too permissive.

**Sessions and reconnecting.** At consent time the server creates a separate
Supabase session just for the AI connector (independent of your browser
login), so using the app and using the connector never log each other out. The
connector's session is refreshed and recovered automatically; if it can no
longer be renewed (e.g. the session was revoked) its token is invalidated. If
Claude reports that the connector "rejected credentials", disconnect and
reconnect it from the connector settings.

The token endpoint requires the registered `client_id` on code exchanges and
refresh requests. Public clients register with `token_endpoint_auth_method`
set to `none` and receive no secret. Confidential clients register with
`client_secret_post` (the registration default) and send their issued
`client_secret` in the request body. Use S256 PKCE and the exact registered
callback URI. Registrations from older deployments were issued secrets. A
connector that previously used one of those registrations without its secret
must reconnect and register with `none` for public mode.

An authorization code can be claimed once. If an exchange reports a server
error after claiming the code, start a fresh login and consent flow to obtain
another code. Refreshing rotates both opaque tokens. Clients should store the
new pair before making another refresh request.

**ChatGPT (requires a Plus/Pro plan — the only paid requirement anywhere in this
setup):** create a Custom GPT (or Apps SDK app), add an Action, and import
`https://your-app.vercel.app/api/v1/openapi.json` as the schema. Set
Authentication to OAuth using the same authorize/token URLs the schema
declares; ChatGPT will walk you through the same login/consent step.

## UI: "Livello"

The interface follows the Livello design spec: the balance is a level. `components/Liquid.tsx` draws the animated liquid (full on Home, a 40 px strip on other screens), `lib/level.ts` computes the level from the 90-day peak balance, and `components/Flow.tsx` draws the income/spent/kept diagram on Analisi. Motion respects `prefers-reduced-motion`. Tokens and rules: `docs/DESIGN-SYSTEM.md`. Implementation progress and open parts: `MEMORY.md`.
