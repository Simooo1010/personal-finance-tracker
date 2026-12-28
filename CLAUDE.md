@AGENTS.md

## Working method and owner choices
- Read `instructions.md`, `MEMORY.md`, `docs/WORKFLOW.md`, and `docs/SPEC.md` every session and before each step. The workflow is adopted from `Simooo1010/claude-project-playbook`; do not modify that upstream repo for this task.
- **Approval mode: Autonomous.** The owner approved `docs/SPEC.md` on 2026-11-05.
- **Production merge: owner OK required.** Routine reviewed commits, pushes, and draft PRs are authorized by `instructions.md`.
- **Acceptance devices:** phone and desktop, light and dark themes. Specific phone/browser remains to be recorded when owner testing begins.
- **Data:** Supabase. Production holds real personal data: no test records and no migrations there without specific authorization. Use the local sandbox (`npm run sandbox`) for everything else.
- **Runtime:** Claude Code in the cloud and Codex on Windows; keep the existing Next.js/React/Supabase stack. Model choice per tool is in `instructions.md`.
- **Subagent models:** Luna or Terra for research, low-stakes work and all read-only tasks, including complex investigation and independent reviews. Sol is for substantive implementation and fixes.
- **Dependencies:** existing `package.json` is the application baseline. Ask before adding runtime dependencies. Dev test/lint tooling is exempt under WORKFLOW section 7; document additions and pin the lockfile.
- **Writes:** preserve existing user-confirmed transactions, debts, transfers, wallets, history, and chat workflows. AI output is untrusted input, never authorization for financial or memory writes. External AI tools remain read-only. Any change to write policy or database schema requires a reviewed spec/migration and verified ownership checks.
- Commands: `npm ci`, `npm run verify` (lint, types, unit tests), `npm run sandbox`, `npm run sandbox:dev`, `npm run test:db`, `npm run build`. GitHub Actions runs all checks. In a cloud session start Docker first: `nohup dockerd >/tmp/dockerd.log 2>&1 &`.
- Layout and data flow: `ONBOARDING.md`. Keep it current when boundaries change.

## Design system
- **Read `docs/DESIGN-SYSTEM.md` before any UI work.** Full system with live previews: https://claude.ai/artifact/8sBWHApieVPbvzWN5m5MwX
- Design decisions and their reasons are logged in `docs/DECISIONS.md`. Add a line there the same day a design decision is taken.
- Fonts: Bricolage Grotesque for text, Unbounded for money amounts only (`font-display`). Weight is chosen by role (see the design system). Never add a font `@import`.
- Money headlines use `components/Money.tsx`.
