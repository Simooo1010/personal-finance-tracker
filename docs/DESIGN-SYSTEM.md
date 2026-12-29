# Design system

Read this before any UI work. The full, browsable system (tokens, nine components with live previews, usage rules) is the Claude design-system artifact **Finance Tracker**: https://claude.ai/artifact/8sBWHApieVPbvzWN5m5MwX (private to the owner). This file is the short version that lives with the code. Decisions and their reasons: [`DECISIONS.md`](./DECISIONS.md).

Source of truth in code: `app/globals.css` (tokens and shared classes), `app/layout.tsx` (fonts), `components/*.tsx`. The app follows the "Livello" spec; the artifact above still shows the look before it.

## Livello in one minute

Money is liquid. The top of Home is air, the balance is the water line, and what holds money is a tank.

- **Tanks hold money, rows list things.** A wallet or a debt total is a tank (`.tank`, `WalletTank.tsx`). Movements, debts and log entries are rows with a 1px divider (`.rows`, `MovementRow.tsx`), never cards.
- **No liquid line through text.** `TallTank` takes its text as `rows` and puts the line between them; `LiquidTank` has no text and shows the exact level.
- **One white control per screen** (`.pill-main` or the white + in the nav). Everything else is an outlined `.pill` or `.circle`. A selected pill turns white through `aria-pressed`.
- **Meaning of a line.** Solid is actual, hatched is money going out in charts, dashed is still open, struck through is settled or undone.
- **No shadows and no gradients.** Depth comes from `bg`, `surface`, `elevated` and `outline`.

| Need | Use |
|---|---|
| Add or edit a movement, debt or transfer | `useOperation()`, never a new form |
| Any other panel | `Sheet` (focus trap, Escape, drag down) |
| Save a change | `useLedgerAction().run(() => commit(...))`; the toast offers “Annulla” |
| Delete | `ConfirmButton` (second tap within 3 seconds) or the row swipe |
| Text field, label | `.field`, `.caps` |
| Money in a list | `.amount` |
| Loading | `ListSkeleton` |

## Fonts

| Role | Font | Where | Loaded by |
|---|---|---|---|
| Text, titles, labels, buttons | Bricolage Grotesque (variable, 200–800) | everything, via `font-sans` | `next/font/google` → `--font-bricolage` |
| Money amounts | Unbounded (variable, 200–900) | headline numbers only, via `font-display` | `next/font/google` → `--font-unbounded` |

- Fonts are self-hosted by Next. Never add a Google Fonts `@import` or a `font-family` ending in a bare `sans-serif`; fallbacks are pinned to `system-ui, Arial, sans-serif` in `layout.tsx`.
- Unbounded is wide. Use it for numbers, never for words or titles (it overflows a 342px phone column).
- `font-thin` is remapped to 200 (neither font has a 100).

## Weight by role

Weight is the personality. Pick by role, never one bold value everywhere.

| Weight | Tailwind | Used for |
|---|---|---|
| 200 | `font-thin` / `font-extralight` | cents in `Money`, fine print |
| 300 | `font-light` | default body text, secondary values |
| 400 | `font-normal` | metadata that needs presence |
| 500 | `font-medium` | row amounts (Unbounded), names in lists |
| 600 | `font-semibold` | section labels, stat totals |
| 700 | `font-bold` | whole euros, buttons, active nav item |
| 800 | `font-extrabold` | page titles only |

## Money

Use `components/Money.tsx` for any headline amount (pass `sign="+"` or `"-"` to put a sign in the same face): whole euros heavy (700, or 600 for stat totals), cents 200, small euro sign at 300. Size comes from the parent (`text-4xl sm:text-6xl` hero, `text-2xl` balances, `text-lg` stats). In lists use the `.amount` class with `signed()` or `fmt()` from `lib/format.ts` (the minus is `−`, not a hyphen).

## Colour (dark by default, light by toggle)

`bg #000000` · `surface #0a0a0c` · `elevated #151518` · `fg #ffffff` · `muted #8e8e93` · `border rgba(255,255,255,.04)` · `income #22c55e` · `expense #f87171` · `debt #c084fc`.

- Dark is the default and applies whenever no choice is stored. Light is switched on in the Home menu on phones and in the sidebar on desktop; it sets `html.light`. Never add a literal colour: use the tokens so both themes work.
- Income and expense always come with a sign, arrow or word, never colour alone.
- Text on a solid `income` or `expense` fill is `text-bg`: black in dark (9.2:1 and 7.6:1), near-white in light, where those fills are dark. Never a fixed black or white.
- Text and placeholders use `text-muted` at full opacity (5.6 to 6.4:1). Only icons may use `text-muted/80` (at least 3.3:1 in light and 4.0:1 in dark, icons need 3:1); never go lower.

Light theme: `bg #f5f5f7` · `surface #ffffff` · `elevated #e8e8ed` · `fg #0a0a0c` · `muted #636366` · `border rgba(0,0,0,.07)` · `income #14753a` · `expense #c42323` · `debt #7e22ce`. Text is at least 4.5:1 on all three surfaces.

- Shape: cards 26px radius, anything tappable is a pill (9999px), sheets round the top 36px.

## Motion

Sections swap instantly and ease in over 0.06s from 60% opacity (never from 0%), only after the first paint: the server HTML and first load show the final look. Page blocks no longer slide in; list rows keep at most about 0.03s of stagger. Do not add exit animations to section changes, and do not fade page content in from 0%.

Waves, bobbing tanks, bubbles and splashes loop only with `prefers-reduced-motion: no-preference`; otherwise they are drawn still.
