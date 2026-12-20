# Handoff, 2026-12-20: the views plan built, the returning-visitor rule next

## State

- **The views plan (`plan-2026-11-30-views.md`) is built, all 8 items, on branch
  `views-one-type`** (worktree `/root/hd-views-b5`, its own `node_modules`). Not deployed:
  the lead holds it until Jackson says yes (lead, 2026-12-20). Deploy it once, from main
  after merging, with `hub-lock prod-restart -- bash scripts/deploy.sh` (the chat warning
  and apology are the script's own).
  - Stack: `views-merge` (items 1, 2, 3, 6, 7, 8; worktree `/root/hd-views-merge`, kept
    for its `node_modules`: shot scripts import Playwright from it) → `views-one-site`
    (item 4) → `views-one-type` (item 5).
  - Checks on `views-one-type`: full suite 3,889 passed, lint, typecheck, build, the
    `one-site-*` and `type-*` mutations red, check:seo no findings, check:csp no
    violations (only `/live-api` 404s: no chat service behind a bare `next start`).
  - Shots: For Jackson, "2026-12-17 High Desert views plan" and "2026-12-20 High Desert
    views items 4 and 5".
- **Item 4, one site:** `ShowTaskbar` (server, no script) in `ShowShell`; the task list
  moved to `src/components/looks/win98/tasks.ts` (Taskbar re-exports it). Win98 hides
  `.hd-show-header`; Night keeps it (`show-pages.css`). `one-site.test.tsx`.
- **Item 5, one type system:** `src/styles/type.css` (imported right after win98.css):
  pixel font for h1, h2, title bars (also the CSS-drawn `::before` ones), menu and status
  bars, the taskbar, `.hd-show-brand`, `.hd-pixel`; body, `.w98-font` and `.w98-button`
  read `--font-sans`; 11/12 px text never at `/85`. `type-system.test.ts`.
- `no-em-dash.test.ts`'s whole-source scan now has 30 s (timed out at 5 s twice under load).

## Next

1. **The returning-visitor rule** (the lead, 2026-12-20: yes, narrowly). In
   `scripts/returning-visitor.mjs`, excuse a same-origin request only when the browser
   itself cancelled it because the page navigated away; any real 4xx/5xx or failed load
   still fails. On a branch, with a test proving a real failure still fails (and a
   mutation). Today paths are excused one by one (`NAVIGATION_NOISE`); e59a5e0 (WebKit
   "Service Worker context closed") is the latest of those.
2. Then the views deploy, when the lead relays Jackson's yes.

## Skipped / decided

- The 14 refused edited copies: skipped (the lead, 2026-12-20).
- Lessons: Turbopack will not build through a `node_modules` symlink outside the
  worktree (a symlink is fine for vitest, not for `next build`); a server-rendered
  `next start` needs `DATABASE_URL="$E2E_DATABASE_URL"` mapped from the e2e env file.
