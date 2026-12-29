# Decisions

A running log of design decisions, newest first. A decision taken in chat is written here the same day. Each line: what was decided, why, what it replaced. The design system itself is in [`DESIGN-SYSTEM.md`](./DESIGN-SYSTEM.md).

## 2026-12-29

Review of the Livello screens for errors and ambiguity (same preview branch).

- **The total is the sum of the wallets, always.** It used to skip transfers, so deleting a wallet that had received a transfer left the total and the wallets disagreeing. Home, the level and the balance chart now count every row; the two halves of a transfer still cancel out.
- **Movements whose wallet no longer exists show as “Senza portafoglio”** on Home, Movimenti and Portafogli, instead of a bare slug and money missing from the tanks.
- **Thousands are always grouped** (1.234,50). Italian formatting leaves four digits ungrouped by default. Zero has no sign.
- **The water line in a tank sits in the nearest gap between two rows of text,** so it never crosses them. The level there is therefore approximate; the gauge on Home and the amount are exact. In a transfer the tanks hold no text and stay exact.
- **The savings line has a dot per step and a legend above the chart.** Spending without income, or more than the income, is 0%. A step with no movements breaks the line instead of being crossed by it.
- **Debiti uses one neutral icon.** Its arrows pointed the opposite way from the same movement in the lists. A note says that open debts count in the balance; closed ones say whether they were a credit or a debt.
- **Clearer labels:** “Questo mese” above the Home pills, “Netto · senza spostamenti” in Movimenti, “Spese dagli altri portafogli” and “Copertura stimata” in Analisi (one wallet is called “Fuori”, so “Spesa fuori totale” read as that wallet), “Dopo lo spostamento” above the transfer tanks.
- **Bubbles rise in the page margins only.** Behind the list one looked like an empty control.

## 2026-12-28

### Livello on every screen (preview branch, not merged)

- **One sheet for every operation.** Entrata, Uscita, Debito and Trasferimento share it: first the amount on a built-in keypad, then the details. Replaces separate forms and the calculator page.
- **Every save can be undone from the toast.** Undo saves the inverse action as a new history entry, so history is never rewritten. Old transfers with only one half cannot be expressed that way and get no undo there.
- **Same navigation for everyone:** Home, Movimenti, +, Analisi, Debiti. Attività was a second list of movements, so it now redirects to Movimenti. Portafogli opens from Home or the sidebar. A menu on Home holds theme, Portafogli and Esci; phones had no way to sign out.
- **The full liquid is on Home only;** other pages sink into a 40 px strip. The level compares the balance with the highest of the last 90 days, counting the one the window opens with.
- **Deleting takes two gestures:** two taps within 3 seconds, or swipe and tap. Bulk delete goes one by one, stops at the first failure and says how many were deleted.
- **Transfer by dragging one tank onto another.** “Sposta” does the same from the keyboard.
- **Analisi is computed by pure, tested functions** (`lib/analytics.ts`): whole days including today, bars grouped by day, week or month so a long range stays readable.
- **“Annulla fino a qui” in the log says how many actions it undoes** and asks first. The chosen action is kept.
- **The connector consent screen lists everything it can read,** chat, AI memory and activity log included.
- **Deviation from the spec:** text on solid green or red follows `text-bg` instead of always black, because black on the darker light-theme fills is not readable enough.

### Ledger

- **A failed save is said next to the button that caused it**, in the open form, with the draft kept (`FormError`: `expense` text on a 10% tint, announced by screen readers). Replaces closing the form as if it had worked.
- **A failed load shows a bar with “Riprova” above every section** (`LedgerLoadError`), so a missing connection is not read as a zero balance.
- **Deleting from Attività asks for a second tap**, like Transazioni already did.
- **The history’s edit button appears only when the movement still exists** and opens its current values. Transfers are edited from their own form.

## 2026-11-16

- **Livello redesign, first slice (Notion task "Integrate into app new UI # 2").** Added the liquid layer (`components/Liquid.tsx`, `lib/level.ts`), the new Home (tanks with gauges and wallet filter, month pills, level label), the floating nav with a white + circle that opens one shared transaction sheet (`TransactionSheetContext`), a white active pill in nav and sidebar, and the Flow diagram on Analisi (`components/Flow.tsx`). Reason: the spec's build order starts with the liquid layer and Home.
- **Shadows removed, `outline` token added.** The spec bans shadows; `--shadow-card`/`--shadow-pill` are now `none`. New `--outline` (#2c2c30 dark, #c7c7cc light) is used where an outline must be seen.
- **Deviations on purpose.** The strip on non-Home screens shows the waves at a fixed height, not the level. Flow on Analisi uses all-time totals until the period chips are built. Theme toggle stays in the Home header instead of a menu.

## 2026-10-31 (night)

- **Independent review fixes.** (1) The first paint no longer shows a dimmed, shifted page: the 60% start state and the inner slides were written into the server HTML and stayed until JavaScript loaded. The layout now skips its start state during the first render (`useSyncExternalStore`: false on the server and during hydration), and the page blocks' small slides were removed, so only later section changes ease in. (2) The inline theme script also sets the browser bar colour, so it is right after a reload in light mode. (3) A theme change in one tab reaches the other open tabs (`storage` event). (4) `proxy.ts` validates the session with Supabase only on `/login` and `/register`, so a session revoked elsewhere no longer bounces people to the dashboard; all other navigation stays network-free. (5) Muted icons are `muted/80` (see above).
- **Known, out of scope.** `/api/ai/chat` and `/api/ai/analysis` check that the user is signed in but do not enforce the AI email allowlist on the server (the allowlist only switches the UI). A full reload of `/dashboard/ai-chat` redirects to Home before the user loads. Both existed before this work.

## 2026-10-31 (evening)

- **Light theme added; dark stays the default.** Tokens live in `app/globals.css` (`:root` is dark, `:root.light` overrides). The choice is stored in `localStorage` (`theme`) and applied by a tiny inline script in `app/layout.tsx` before first paint, so there is no flash. No stored choice means dark, whatever the system setting says. The toggle is a small round button in the Home header, next to the history button (`components/ThemeToggle.tsx`); it is not repeated elsewhere.
- **Light palette is checked, not guessed.** `bg #f5f5f7`, `surface #ffffff`, `elevated #e8e8ed`, `fg #0a0a0c`, `muted #636366`, `income #14753a`, `expense #c42323`, `debt #7e22ce`. Every text pair is at least 4.5:1 on all three surfaces and on its own 10% tint; icons at least 3:1. An automated scan of every page, both themes, phone and desktop, found 0 failures.
- **Colours that were hard-coded are now tokens**: debt badge (`debt`), log info chip (`info`), analytics chart series (`chart-1..3`), card and nav shadows, and every placeholder (`::placeholder` uses `muted`).
- **Section changes are instant, not animated out then in.** The dashboard layout used `AnimatePresence mode="wait"` (0.18s out, then 0.18s in, over 360ms before anything changed). Now the new section replaces the old at once and eases in from 60% to 100% opacity in 0.06s. It never starts from 0%, so there is no empty frame between sections. Page blocks keep their small slide but no longer fade from zero, and their stagger is capped at about 0.03s. This is the one visible change to the interface made for speed.
- **Why it was slow, and what fixed it** (measured with a harness against the built app and a mock Supabase with 100ms latency; before: about 520ms per section change, up to 870ms; after: 105 to 150ms):
  - the layout exit-then-enter animation (360ms);
  - `proxy.ts` called `supabase.auth.getUser()`, a network round trip, on every navigation request;
  - nothing was prefetched because navigation used `router.push` on buttons (now every section is prefetched by both navs);
  - client code called `auth.getUser()` (network) on every mount and before every save (now `getLocalUser()`, which reads the stored session);
  - Home recomputed all totals on every render (now memoized), and the ledgers mounted every transaction as an animated row (now the first 20 render, the rest load as you scroll: `lib/useIncrementalList.ts`).
- **Security trade-off in the proxy, on purpose.** `proxy.ts` now decides the `/dashboard` and `/login` redirects from the session cookie (`getSession()`, no network) instead of validating it with Supabase on each navigation. It still refreshes expired tokens. This redirect is a convenience only: the data is protected by Supabase row-level security, and the API routes still validate the user with `getUser()`. A forged cookie would show an empty dashboard shell and no data.
- **Fluidity is tested, not assumed.** The harness records dropped frames, long tasks, layout shift, blank frames, opacity flicker and root remounts during every section change. It found a real bug (a 3 to 13 frame empty dip between sections, caused by stacked fades from 0%), fixed above.

## 2026-10-31 (later)

- **Contrast gaps fixed.** Text on solid `income`/`expense` fills (buttons, active segmented controls, delete confirmations, hover states) is now `bg` black instead of white: 9.2:1 and 7.6:1, up from 2.3:1 and 2.8:1. Text and placeholders that were `muted` at 30 to 60% are now full `muted` (5.6 to 6.4:1). Icons that were at 40 to 50% are now `muted/80` (at least 3.3:1 in light, 4.0:1 in dark; first set to 70%, which measured 2.96:1 on the light page and was raised after review). Brand colours themselves are unchanged. Supersedes the "recorded, not re-tinted" decision below.

## 2026-10-31

- **Two fonts: Bricolage Grotesque for text, Unbounded for money.** Chosen by the owner from a board of options (SF Pro, SF Rounded, SF Mono, Unbounded, Bricolage Grotesque, Fraunces, Syne, Big Shoulders Display, each in light, balanced and bold). Replaces Barlow. The owner asked for something more particular and for boldness.
- **Fonts are self-hosted through `next/font/google`.** Replaces a Google Fonts `@import` with a bare `sans-serif` fallback, which each browser resolved to a different font. Fallback is now pinned to `system-ui, Arial, sans-serif` and the app makes no request to Google at runtime.
- **SF (the Apple system font) was considered and rejected.** It cannot be embedded on the web, so it would show only on Apple devices and fall back elsewhere, which was the original problem.
- **Weight is the personality, chosen by role, never one bold value.** 200 cents and fine print, 300 body, 400 metadata, 500 row amounts, 600 labels and stat totals, 700 whole euros, buttons and active nav, 800 page titles only. Both fonts are variable, so every step renders exactly.
- **Money is split-weight.** Whole euros heavy, cents at 200, euro sign small at 300 (component `Money`). Replaces the all-`font-thin` numbers. The same value is formatted as before; only weight changed.
- **Unbounded only for numbers.** It is wide and would overflow a 342px phone column in titles. Hero balance is 36px on phones, 60px from sm up.
- **`font-thin` now means 200.** Neither font has a 100 weight, so the Tailwind `thin` weight is remapped to the lightest real one.
- **Dark only, documented as such.** (Superseded the same evening: a light theme was added, see above.)
- **Colour contrast gaps were first recorded, not re-tinted** (white on solid `income`/`expense` fills, `muted` below full opacity). Fixed later the same day, see above.
- **Design system is built from the code, not from screenshots.** Source of truth: `app/globals.css`, `app/layout.tsx`, `components/*.tsx`. Components are static renditions; the React code stays in the repo.

## Open

- Enforce the AI allowlist on the server routes; stop the `/dashboard/ai-chat` reload redirect.
