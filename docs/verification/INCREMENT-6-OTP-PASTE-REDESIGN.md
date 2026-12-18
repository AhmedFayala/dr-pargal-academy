# Increment 6 — Confirmation-code paste redesign and root-cause table action fix (2026-12-18)

**Scope:** one dashboard refinement on staging behind the existing Access gate: the shared
confirmation-code experience on `/signin` step 2, the step-up modal and `/enrol`, plus the bundled
root-cause fix for table action labels wrapping. Staging only, synthetic data only. No production,
gate, owner-account, seed, session-lifetime, step-up classification/window, TOTP, or course-selector
change. No settled label/count work is reopened.

## 0. Verified starting state (OBSERVED, 2026-12-18 before any write)

| Item | Observed value | Evidence |
|---|---|---|
| Repository `main` | `690dd24167e34539c2497f08e00abceb41238e62`, working tree clean | `git status --short --branch`, `git rev-parse HEAD main` |
| Deployed staging tag | `staging-2026.12.18.2` → `f649b6f687d8db070d72a0fbb8f2251b474ca042` (annotated tag object `8390ec10…`) | `git rev-parse staging-2026.12.18.2^{commit}`; `bash scripts/verify-state.sh` PASS |
| Deploy receipt | `/srv/drpargal/staging/receipts/20261218T144922Z-staging-2026.12.18.2.json`; health live/ready 200/200; units active | `verify-state.sh` |
| Graph | 3414 nodes / 7642 links / 185 communities, `built_at_commit 71960c7`; diff `71960c7..main` is docs only | `graphify-out/graph.json`; `git diff --name-only 71960c7..HEAD` |
| Admin build | existing `apps/admin/dist` matches `main` source (docs-only commits after 71960c7) | baseline probe below |

**Cold-start / scope checks.** `AGENTS.md`, `docs/STATE.md`, `docs/SESSION-HANDOFF.md` and the D1
design system were read; `scripts/verify-state.sh` passed. The assignment's stated starting main
(`690dd24`) and tag target (`f649b6f`) match the live repository exactly; `main` is one docs-only
commit ahead of the tag, as recorded in `STATE.md`.

### 0.1 Skills and tools used, and why

| Tool / skill | Why used | Evidence |
|---|---|---|
| `graphify` skill + `graphify query` on the existing graph | Locate `OtpField` and its consumers before editing; the graph already existed and was current (docs-only diff since `built_at_commit`). Queries: "OtpField paste code confirmation component" (truncated BFS, 166 nodes, 40 shown at 1200-token budget) and "table row actions cell column width CSS" (truncated BFS, 282 nodes, 27 shown at 800-token budget). Confirmed `OtpField` consumers in `Field.tsx`, `SignIn.tsx`, `Enrol.tsx`, `StepUpModal.tsx`, and `tools/receipts/usability.mjs`. The graph is AST-only and has no CSS grammar, so the table action root cause was read from `app.css` and measured in the browser rather than taken from the graph. | `/root/.hermes/cache/scratch/dpa-otp-redesign/before-graph/` (query outputs + baseline `graph.json`/`GRAPH_REPORT.md`) |
| `frontend-ui-engineering` skill | UI quality rules: rendered measurement over screenshots, reserved layout lines, strict clipboard grammar, focus/zoom/reduced-motion checks, 21st review gate | Used throughout; final gate receipt recorded below |
| Browser receipt harness (`tools/receipts/lib/cdp.mjs`, `server.mjs`) | Real Chromium rendering + DOM/computed-style measurements against the synthetic stub | Baseline + post-change JSON/screenshots in `/root/.hermes/cache/scratch/dpa-otp-redesign/` |
| Project receipts (`tools/receipts/run-all.sh`) | Existing contrast, parity, visual matrix, motion, performance, rulings and usability gates | Receipts under `apps/admin/receipts/` |

### 0.2 Baseline defects measured before code

All values are OBSERVED from the built admin against the synthetic stub
(`/root/.hermes/cache/scratch/dpa-otp-redesign/baseline.json`, script `baseline-probe.mjs`).

| Defect | Baseline measurement |
|---|---|
| OTP group overflow at 320 px | Sign-in card inner width 238 px; six cells are 48 px with 8 px gaps (328 px total). In both locales the first cell starts at x=41 and the sixth ends at x=369: 65 px beyond the card's right edge (304) and 49 px beyond the 320 px viewport. `documentElement.scrollWidth` reports the 49 px overflow in LTR (`en`) and 0 in RTL (`ar`) while the cell boxes still run past the viewport edge. Same geometry on `/enrol`; the step-up modal has the same 238 px inner width and same overflow. |
| Uncentered / inconsistent OTP width on wide forms | At 1440 the sign-in field is 430 px wide, the six fixed cells occupy only the first 328 px, and the full-width paste button stretches to 430 px; on the modal the field is 510 px. Header, cells and helper do not share one width. |
| Paste block competes with primary action | `OtpField` renders a 48 px full-width secondary button below the cells on all three surfaces (measured 238×48 at 320, 430×48 on sign-in 1440, 510×48 on step-up 1440), increasing each surface's height. |
| Table action labels wrap | At 1440, `Students / Grant` label renders on 3 lines (`labelLines=3`, button 67 px tall); `Plans / Edit` 3 lines (67 px); `Settings / Revoke sessions` 7 lines (151 px tall). Arabic: `منح` 2 lines, `تعديل` 3 lines, `إبطال الجلسات` 5 lines (109 px). Root cause read in `app.css`: `.table__cell--actions { inline-size: var(--tap); }` (48 px before 20 px cell padding) plus `.table td { overflow-wrap: anywhere; }` and `.row-actions { flex-wrap: wrap; }`, with buttons inheriting wrapping. |

## 0.3 Design judgment (written before implementation, 2026-12-18)

**Judgment: the proposed direction is the best integrated option; implement it as specified.**

Reasons from the code, tokens and measurements above:

1. **One component is the real root fix.** The three surfaces already share `OtpField`; the current
   defects (fixed 48 px cells, full-width secondary paste block, cell-local paste parsing, clearing
   the code on every failure) come from that component's API and from surface-level catch blocks.
   A single stateful component with a discriminated verification outcome removes the duplicated
   and untruthful error handling at the source, instead of patching three call sites.
2. **The label-row pill matches the D1 control language.** D1 §7.1/§7.2 defines 48 px tap target,
   14 px radius controls, 12/600 captions and a 1.7 px line-icon language; a compact pill face
   inside a 48 px hit area is a new composition of existing tokens, not a new material or colour.
   It removes the secondary block that competed with the primary action and shortens all three
   surfaces.
3. **A measured, centered unit fixes both width defects at once.** One `max-inline-size: 328px`
   container with six equal `minmax(0, 1fr)` tracks (max 48 px each, gap contracting with a
   token-clamped value) gives the header, cells and reserved status line one shared width, zero
   overflow at 320 px and full-size cells on desktop — no surface-specific overrides.
4. **The error taxonomy must be fixed at the root.** The server returns `INVALID_MFA_CODE` for a
   wrong/expired/replayed TOTP code, `RATE_LIMITED` for limits, and `SESSION_EXPIRED` for a dead
   session; everything else is an internal/network/other failure. Mapping those to explicit
   component phases (`invalid_code`, `rate_limited`, `network`, plus clipboard states) is the only
   way to stop sign-in clearing on every failure, step-up calling every failure an invalid code,
   and enrolment marking the code invalid for password or link failures.
5. **The table fix is independent and root-cause small.** Sizing the action column to content
   (`width: 1%` + `white-space: nowrap` on the action cell/buttons) while data cells keep
   `overflow-wrap: anywhere` and the wrapper keeps `overflow-x: auto` makes labels stay on one line
   without a fixed pixel column and lets the long data columns absorb compression or the table
   scroll. No alternative design is materially better.

**No deviation from the owner's direction is proposed.** Implementation proceeds in the same
assignment without waiting for another prompt; two PRs are used for the smallest sensible split:
one for the table action root-cause fix, one for the integrated confirmation component and its
receipts. A docs close-out PR records the deploy and final state.

## 1. Root-cause table action fix

**Change (SOURCE-DERIVED, `apps/admin/src/styles/app.css`):** `.btn` now has
`white-space: nowrap`; `.table__cell--actions` no longer pins the column to `var(--tap)` (48 px
before 20 px cell padding) and instead sizes to content with `inline-size: 1%`,
`white-space: nowrap`, `overflow-wrap: normal`; `.table__cell--actions .row-actions` no longer
wraps. Data cells keep `overflow-wrap: anywhere`, and `.table-wrap` keeps `overflow-x: auto`, so
long data columns absorb compression and a narrower table scrolls inside its card rather than
widening the document.

**Verification (OBSERVED):** `node tools/receipts/action-labels.mjs --server-port 4189` against the
built admin: **36 states, 0 failures** (3 routes × 2 locales × 2 themes × 3 widths). At 1440 px in
both Arabic and English, `Students / Grant`, `Plans / Edit` and `Settings / Revoke sessions` each
render on exactly **1 text line** with a **48 px** button height (baseline: 3/3/7 lines English,
2/3/5 Arabic); action cells size to content (130.5/145/211.4 px Arabic, 150.5/137.1/235.5 px
English), `row-actions` computes `nowrap`, document overflow is 0 at 1440/768/390, and the 768 px
tables scroll inside their wrapper (`scrollW` 729–932 vs wrapper 620–670) without document
overflow. Receipt: `apps/admin/receipts/action-labels.json`; script wired into
`tools/receipts/run-all.sh`. **Merged as PR #66, squash commit `bd219f0`** (required checks
verify/security/analyze/CodeQL green on head `b1c37f5`; admin merge under the owner's 2026-12-18
assignment with ruleset bypass recorded; 5 files changed).

## 2. Integrated confirmation component

### 2.1 Implementation

| Change | Detail |
|---|---|
| New stateful component | `apps/admin/src/components/ui/OtpCode.tsx` replaces the old `OtpField` block in `Field.tsx`. It owns the label-row paste pill, six LTR cells, reserved status line, paste/clipboard parsing, verification lifecycle, race lock and focus behavior. Surfaces keep only their API call and surface policy. |
| Pure core + tests | `otp-core.ts` contains `normalizeDigits`, `parseOtpText`, the explicit phase reducer and lock/assertive helpers; `otp-core.test.ts` adds 9 unit tests to the workspace test suite (`apps/admin/package.json` adds `test: vitest run` and the existing catalog `vitest` dev dependency; lockfile updated). |
| Shared API | Props: `label`, `hint`, `value`, `onChange`, `onVerify(code) → Promise<OtpVerifyOutcome>`, `onSuccess`, `onSessionExpired`, `beforeAutoSubmit` gate, `disabled`, imperative `{submit, focusFirst}` handle. Outcomes are discriminated: `success`, `invalid_code`, `rate_limited`, `network`, `session_expired`, `rejected`. |
| Surfaces | `/signin` step 2 (`SignIn.tsx`): challenge expiry timer from `expiresIn`, credentials-step notice on challenge/session expiry, success fade (`--motion-base` opacity) before route change; `SessionProvider.confirmSignIn` no longer navigates before the success state. Step-up (`StepUpModal.tsx` + `SessionProvider.tsx`): `onSubmit` returns the token, `onDone` settles it only after success paint; cancel/close/Escape are locked while verifying (`Modal` gains `dismissible`); `onSessionExpired` settles cancel and locks to sign-in. Enrolment (`Enrol.tsx`): password gate on auto-submit, password/field focus, unrelated failures (`PASSWORD_BREACHED`, link/gate/validation) return `rejected` and never mark the code invalid. |
| Identity / icon / i18n | Clipboard line icon added to `icons.tsx` (1.7px stroke path, existing `Icon` renderer). Visible pill text `Paste` / `لصق`; accessible name `Paste code` / `لصق الرمز`; new keys in both catalogs for cell labels, reading/verifying/success, rate-limited, network, challenge expiry and enrolment password gate; i18n tests extended. |
| CSS (tokens only) | `.otp-field` is a 328px max centered unit; header grid `minmax(0,1fr) auto` with 8px gap; `.otp` grid `repeat(6, minmax(0,1fr))` with `gap: clamp(--space-1, 1.5vw, --space-2)`; cells 48px high, max 48px wide, `--c-surface-raised`, `--c-border-control`, `--radius-md`, `tabular-nums`, `dir=ltr`; pill hit area 48px high with 32px opaque face (`--c-surface-raised`, `--c-border-control`, `--radius-full`, `--c-primary`, 12/600, no shadow, no glass). Status line reserved `calc(--text-caption × --leading-body × --arabic-leading-scale × 2)` = 44.3px. State borders use `--c-success` / `--c-warning` / `--c-danger` with one meaning each. |
| Motion | Stagger `otp-cell-in` uses `--motion-micro` (90ms) with delay `calc(--motion-micro × index / 2)` (0, 45, 90, 135, 180, 225ms) — at most two cells overlap, LTR order because the group is `dir=ltr` in both languages; shake `otp-shake` uses `--motion-base` (180ms), transform only; success check `otp-check-in` uses `--motion-fast` (140ms), opacity+scale; surface exit fade uses `--motion-base` opacity. All keyframes animate transform/opacity only. Reduced-motion block removes the cell stagger, shake and check scale via `animation-name: none !important` while preserving colour, icon, text and focus changes; spinner remains the documented loading-spinner exception. |
| Topbar narrow fix | The pre-existing 360px overflow on the step-up host page (`/reports`: 16px Arabic / 23px English, measured top-bar minimum 376/383px) was fixed at the root by moving the wordmark-hiding breakpoint from 359px to 383px; 384px is the first width where the full row fits. 1024px+ keeps the topbar wordmark hidden as before because the sidebar carries the brand (no desktop/tablet regression: matrix 20+8 states and parity 0px). |
| Alternative rejected | Keep the old full-width secondary paste button and patch each surface: rejected because it repeats the composition/height defect and duplicates error mapping. Wrap a fixed-width code in a horizontal scroller at 320px: rejected because the owner asked for zero overflow and fluid equal tracks. Narrow `.btn` nowrap to only table action cells: not needed after the 84-state sweep below showed zero overflow/label failures with the general rule. |

### 2.2 Phase model (one component, all three surfaces)

| Phase | Entry | Pill icon / tone | Status line (role) | Cells / lock |
|---|---|---|---|---|
| `idle` | empty/partial manual edit, reset | clipboard / muted | hint (`status`, polite) | editable |
| `filled` | six digits manual or blocked auto-submit | clipboard / muted | hint or gate message (`status`, polite) | editable, no auto-submit |
| `reading` | pill read in flight (sequence-guarded) | spinner / muted | Reading clipboard… (`status`, polite) | editable; stale read ignored on edit |
| `verifying` | pill/keyboard/full-input complete paste or manual submit | spinner / muted | Verifying… (`status`, polite) | cells, pill, primary locked; one request |
| `success` | `onVerify` → success | check / success | Verified. (`status`, polite; success colour) | locked; exit after paint via surface callback |
| `invalid_code` | `INVALID_MFA_CODE` | alert / danger | `error.INVALID_MFA_CODE` (`alert`) | cleared, one 180ms shake, focus first cell |
| `clipboard_denied` | readText rejected/absent | alert / warning | denied message (`alert`) | typed digits retained, focus pill |
| `clipboard_invalid` | strict grammar reject (pill or keyboard) | alert / warning | invalid clipboard message (`alert`) | typed digits retained, focus pill |
| `rate_limited` | `RATE_LIMITED` | alert / warning | calm waiting message (`status`, polite) | cleared, focus first cell, no retry |
| `network` | other/internal/exception | alert / warning | “code is kept; try again” (`status`, polite) | code retained, no shake, no invalid mark |

### 2.3 Parser, race and error-truth rules

- **Strict clipboard grammar:** trim + normalize Arabic-Indic (U+0660–0669) and Eastern Arabic/Persian
  (U+06F0–06F9) digits; accept exactly six digits or 3+3 with one space/hyphen; partial 1–5 digits
  (one optional separator) fills manually on keyboard paste only; empty, 7+ digits, unrelated text
  containing six digits and malformed separators are rejected without filling or submitting.
- **Auto-submit only:** complete pill paste, complete keyboard paste or a full-code input/autofill
  value in any cell (including the first cell, which alone carries `autocomplete="one-time-code"`;
  the other five are `off`). Manual typing never auto-submits; keyboard partial paste never
  auto-submits. Enrolment’s `beforeAutoSubmit` gate fills the code, focuses the first incomplete
  password field, shows a warning status message and performs no request when passwords are missing,
  short or mismatched.
- **Race safety:** synchronous in-flight ref + phase lock gives one request for double click,
  repeated paste, Enter/form submit during verification, repeated clipboard/input/animation events.
  Step-up cancellation is unavailable during verifying; session expiry closes the confirmation and
  returns to sign-in without an invalid-code claim. A valid step-up code followed by an action
  refusal closes the confirmation as success and leaves the action error in the action dialog.
- **Error taxonomy:** sign-in invalid code clears/shakes; rate-limited clears calmly; network keeps
  the code; challenge/session expiry returns to credentials with the challenge-expired notice.
  Step-up, enrolment and sign-in each map only `INVALID_MFA_CODE` to invalid code; `RATE_LIMITED`
  to rate-limited; other failures are network or surface `rejected` outcomes. Enrolment
  `PASSWORD_BREACHED` shows its banner/focus on the password field with the code kept and no
  invalid styling.

### 2.4 Accessibility and input handling

- Group `role=group` labelled by the label; six unique per-cell labels (`{label}, digit {index} of
  {total}` with locale digits); group and every cell described by the reserved status line;
  assertive `role=alert` only for invalid code and clipboard errors, polite `role=status`
  (`aria-live=polite`) for verifying/success/rate/network/hint; one live region, no duplicated
  surface error. Pill has full-action `aria-label`, short visible label, 48px hit area and visible
  2px/2px focus ring on the opaque face; cells have 2px/2px focus ring. Keyboard: focus selects an
  existing digit; digit key overwrites and advances; Backspace clears current or moves back to an
  empty previous cell; Delete clears; Home/End and ArrowLeft/Right move in the always-LTR group in
  both locales. Tab order in both locales is pill → six cells → primary action. Forced-colors rules
  map controls to Canvas/CanvasText/Highlight and status text stays visible.

## 3. Evidence (reconciled)

All final receipts are regenerated by `bash tools/receipts/run-all.sh` on the exact committed tree;
`apps/admin/receipts/usability.json` holds every row/cell behind these counts and
`outputs`/`problems` are zero-failure at the final run. Counts in = counts out; no silent drops.

### 3.1 Layout, responsive and parity (usability.json)

- **60 layout states** = 3 surfaces (`/signin` step 2, `/step-up`, `/enrol`) × 2 locales × 2 themes ×
  5 widths (320/360/390/768/1440); **0 failures**.
- Shared unit width (header = cell group = status = field) at each width: **238 / 278 / 308 / 328 /
  328 px**; centered on the form/modal body in every cell (center delta ≤0.75px); max unit width
  328px.
- Fluid cells: **35.7px @320, 41.8 @360, 46.5 @390, 48 @768/1440**; equal tracks (delta ≤0.15px),
  height **48px** each; gaps **4.76 / 5.44 / 5.8 / 8 / 8 px**; zero overflow and zero viewport
  offenders in all 60 states. Cell boxes at 320/360 are narrower than 44px wide (fluid six-track
  constraint; height 48px and WCAG 2.5.8 24px minimum pass); pill (48px hit / 32px face) and every
  primary action are ≥44px.
- Pill: width **71.2px ar / 81.6px en**, height **48px**, opaque face 32px, radius 999px, weight
  600, 12px, white-space nowrap, one label line, border/fg/bg equal tokens `border-control` /
  `primary` / `surface-raised`; aria-label full action; label at inline-start and pill at
  inline-end mirrored in ar/en; header grid two tracks with 8px gap. No nested glass, no shadow.
- Status line reserved **44.3px** in every layout state; sign-in primary, step-up modal footer and
  enrolment primary y-position **0px delta** across their state sequences at 320px in ar and en
  (`reserve`: 6 records).
- Light/dark **parity: 30 pairs** (surface × locale × width), max geometry delta **0.1px**, text
  identical.
- **200% zoom:** 6 states (3 surfaces × ar/en at 720×450 CSS layout viewport, DPR 2) — 0 overflow,
  field 328px, pill 48px, cells 48px; screenshot `zoom-200-signin.png`.
- **General `.btn` nowrap sweep:** **84 states** (7 dashboard routes × 320/360/390 × ar/en ×
  light/dark), **612 visible `.btn` buttons measured**, **0 label-overflow / parent-overflow /
  below-44px / document-overflow failures**. No narrowing of the general rule is required.
- **Topbar breakpoint:** **16 states** (ar/en × 320/360/383/384/390/768/1024/1440): wordmark
  hidden and topbar fits at ≤383; visible and fits at 384–1023; hidden by design at ≥1024 with the
  sidebar brand visible and fits; bar `scrollWidth == clientWidth`, document overflow 0 in every
  state.

### 3.2 State matrix (40 cells = 10 states × 4 theme/locale cells)

**0 failures.** Each state matches exact phase, status text, status role (`alert` for invalid code
and clipboard errors; `status` + `aria-live=polite` otherwise), tone colour token per theme, pill
icon (clipboard path, spinner, check path, alert path), cell retention/clearing, lock state, focus
target and single request count:

| State | Cells | Status / role | Key assertions |
|---|---|---|---|
| idle | 4/4 | hint / polite | empty, clipboard icon |
| filled | 4/4 | hint / polite | 6 manual digits, 0 requests, primary not loading |
| reading | 4/4 | Reading clipboard… / polite | spinner, aria-busy, delayed read |
| verifying | 4/4 | Verifying… / polite | cells+pill+primary locked, 1 request, spinner |
| success | 4/4 | Verified. / polite | check icon, success border class/colour |
| invalid_code | 4/4 | invalid message / alert | cleared, shake seen, `otp--invalid`, aria-invalid, focus first cell, 1 request |
| clipboard_denied | 4/4 | denied / alert | typed “12” retained, focus pill, alert icon, 0 requests |
| clipboard_invalid | 4/4 | invalid clipboard / alert | typed “12” retained, focus pill, alert icon, 0 requests |
| rate_limited | 4/4 | calm waiting / polite | cleared, focus first cell, no retry after 450ms, 1 request |
| network | 4/4 | code kept / polite | “222222” retained, warning class, no shake, no aria-invalid, primary enabled, 1 request |

Enrolment with incomplete passwords is covered in §3.4 (`filled`, code `135790` kept, notice in
both locales where tested ar, focus `new-password`, 0 requests).

### 3.3 Parser matrix (16 cases: 10 pill + 6 keyboard/input)

**0 failures.** Pill: plain `135790`, grouped space `135 790`, grouped hyphen `135-790`,
Arabic-Indic `١٣٥٧٩٠`, Eastern Arabic `۱۳۵۷۹۰` — each sends exactly `135790` once; unrelated
`abc 135790`, extra `1357901`, empty, partial `123` → `clipboard_invalid`, existing `12` kept, 0
requests; denied clipboard → `clipboard_denied`, `12` kept, 0 requests. Keyboard paste full →
distributed + auto-submitted once; keyboard partial `123` → cells `123`, `idle`, 0 requests;
keyboard unrelated → `clipboard_invalid`, `12` kept, 0 requests. Full-code input event into cell 4
and into first cell → each sends `135790` once; Arabic digit input `٥` normalises to Western `5`.

### 3.4 Race matrix (5 records), surfaces (15 records) and privacy (7 records)

- **Races:** double-click pill → 1 confirm; repeated paste + Enter + extra paste + 7 animationend
  completion events during verification → 1 confirm; slow response 650ms → verifying locked
  (cells+pill+primary), elapsed **685ms**, 1 request, success; cancel during step-up verification
  → cancel/close disabled, confirm loading, modal stays open until result, **1** step-up request,
  export requests **2** (initial no token, replay with `x-step-up-token`), modal closes; action
  refusal after valid step-up (Plans edit) → step-up modal closed, Edit-plan dialog shows
  `PLAN_CHANGE_NOT_ALLOWED` banner, no invalid-code text, **1** step-up POST, **2** PATCH requests
  with matching idempotency key and step-up header only on replay.
- **Surfaces (15):** sign-in server `SESSION_EXPIRED` and client challenge timer both return to
  credentials with the exact challenge-expired notice and no invalid-code text; step-up cancel
  before verification closes with 0 requests; step-up invalid / rate / network produce exact
  invalid / rate / network states (network retains `222222`); step-up session expiry returns to
  `/signin` with modal OTP gone and no invalid claim; enrolment incomplete passwords (ar), short
  password → focus `new-password`, mismatch → focus `confirm-password`, code kept, 0 requests;
  valid password paste auto-submits once and reaches done; manual six-digit typing does not
  auto-submit and manual Complete succeeds; enrolment invalid / rate / network exact states;
  `PASSWORD_BREACHED` keeps `333333`, shows its banner, focuses password, no invalid class.
- **Privacy (7):** sign-in invalid/network/success, step-up invalid/success, enrolment
  invalid/success — **0 code leaks** in console logs, localStorage, sessionStorage, cookie or
  URL; clipboard content unchanged before/after (no write-back; the code is only in component
  state/DOM).
- **Accessibility:** 4 records (ar/en) verify group role+label, 6 unique localized cell labels,
  status-id described-by on group and every cell, first-cell-only `one-time-code` + five `off`,
  LTR cells, tabular-nums, short pill text + full aria label; tab order ar/en **pill → 6 cells →
  primary button**; 8 focus-ring records (sign-in glass + step-up modal × light/dark × ar/en) all
  solid 2px/2px focus token; keyboard ar/en records show focus selection (0–1), overwrite
  `123456→129456` focus 3, Backspace filled `12956` focus 3, Backspace empty `1256` focus 2,
  Delete unchanged, Home 0 / End 5 / Left 4 / Right 5.
- **Forced colors (4 records):** Canvas border/background/color and CanvasText status in ar/en;
  invalid state remains alert + message. **Reduced motion (5 entries):** no `otp-cell-in`,
  `otp-shake` or `otp-check-in` animation; CSS animationName `none` on cell/group/check; success
  still `Verified.` + check; invalid still message + first-cell focus. Normal motion shows 6
  `otp-cell-in` animations (90ms, delays 0–225ms, opacity/transform only) plus shake observed.

### 3.5 Receipts and gates

| Receipt | Final observed result |
|---|---|
| Contrast (`contrast.json`) | **332** non-decorative pairs (166 light / 166 dark), **0 failures**; worst text 4.6 light / 5.58 dark, worst UI 4.22 / 4.59 |
| Visual matrix (`visual-matrix.json`) | **20 overview + 8 sign-in states, 0 failures** |
| Theme parity (`theme-parity.json`) | max geometry delta **0px**, text identical, counts equal |
| Motion (`motion.json`) | **0 failures, 0 runtime problems**; 19 transitions, 12 animations, max non-spinner 280ms; infinite only the two spinners |
| Performance (`performance.json`) | budgets pass: JS **145.7 KB gzip** (180), CSS **8.3** (45), fonts 0 (220), total **154.6** (450); p95 **16.7–16.8ms**, worst 16.8ms, **0 frames >50ms** |
| Rulings (`rulings.json`) | **0 failures** |
| Usability (`usability.json`) | layout 60, state 40, parser 16, races 5, surfaces 15, privacy 7, button sweep 84, topbar 16, a11y 4, focus rings 8, keyboard 2, zoom 6, forced colors 4, motion 5; **0 failures**; notes 0 |
| Action labels (`action-labels.json`) | 36 states, 0 failures |
| Tests (`pnpm check`, forced) | **19/19 tasks**; **380 tests / 43 files** (API 161/15, email 34/4, core 32/5, contracts 31/1, db 27/1, worker 24/6, contracts-gen 17/2, config 12/1, design-tokens 15/3, i18n 11/1, guards 7/3, admin 9/1); build 12 tasks, typecheck 20, lint exit 0, boundaries/contracts/guards PASS |
| 21st review | `21st review apps/admin/src/components/ui/OtpCode.tsx --json --strict` → errors 0, warnings 0, suggestions 0, filesReviewed 1 (other generated receipts are covered by the browser receipts) |

**Screenshot set (16 files, 3.13 MB):** 10 state-matrix shots (English light, one per state), 4
layout shots at 390px (sign-in ar light RTL, sign-in en light, step-up en light, enrol en light),
1 sign-in en dark 390, and 1 200% zoom shot. All 60 layout cells and 40 state cells remain in
`usability.json`; older stale shots (24 pre-redesign images and redundant dark/ar variants) were
removed rather than retained.

### 3.6 Skills and tools used

| Tool / skill | Use and reason |
|---|---|
| `graphify` | Existing graph queried before edits (`OtpField` consumers and table CSS context; saved baseline queries/graph in scratch). Full code-only rebuild after the final code commit records the new node/link/community counts; CSS remains the stated AST blind spot. |
| `frontend-ui-engineering` | Composition/motion/a11y/measurement rules, reserved lines, strict clipboard grammar, focus/zoom/reduced-motion/forced-colors checks, 21st review gate. |
| `hindsight-memory` skill / cold-start docs | Project state/handover/design system read; bank recall is recorded separately at close-out if available. |
| Browser receipts (`tools/receipts`) | Real Chromium CDP measurements against synthetic stub; all receipt scripts including new `action-labels.mjs` and rewritten `usability.mjs`. |
| `21st review` | Executed and recorded; no findings for the changed component. |
| Graphify / system checks | `git`, `pnpm check`, `scripts/verify-state.sh`, `scripts/naming-guard.sh`, `scripts/docs-check.sh`, gitleaks/CI security after push. |

### 3.7 Notes closed from review

1. **`.btn` nowrap risk:** closed by the 84-state/612-button sweep (§3.1) at 320/360/390 across
   all seven dashboard routes in ar/en light/dark: zero label overflow, zero parent/viewport
   overflow, zero sub-44px buttons, zero document overflow. The general rule stays.
2. **Topbar 383px breakpoint:** closed by the 16-state breakpoint probe (§3.1) plus matrix/parity;
   root cause was the measured 376/383px minimum row width at 360px, and 384px is the first width
   where the full row fits; no desktop/tablet regression.
3. **Screenshot size:** reduced from 24 shots/4.85 MB to 16 shots/3.13 MB; stale and duplicate
   generated shots removed; JSON retains every layout/state cell.
4. **Secrets / code leakage / clipboard write-back:** no secret-shaped additions in the diff;
   privacy receipt proves no code in logs/storage/cookie/URL and no clipboard write-back; app code
   contains no `clipboard.writeText` (only the synthetic receipt harness sets test clipboard
   content).

## 4. Merge, deploy and post-deploy verification

### 4.1 Merge and tag

| Item | Verified state |
|---|---|
| PR #66 (table action labels) | Head `b1c37f5`; checks verify/security/analyze/CodeQL green; squash-merged **`bd219f0`**; 5 files |
| PR #67 (confirmation component) | Head `f5ebd9904459007eb18ceee623d226ab60c9441a`; checks **verify pass 1m26s, security pass 14s, analyze (actions) pass 45s, CodeQL pass**; squash-merged **`92051164774f8894918feb68e808fb22807602d9`** on 2026-12-18; 69 files changed, +20,802 / −1,344; admin merge under the owner's bounded close-out assignment with ruleset bypass recorded |
| `main` at close-out | `92051164774f8894918feb68e808fb22807602d9` (PR range #66, #67; previous `bd219f0` PR #66 / `690dd24` PR #65) |
| Tag | Annotated **`staging-2026.12.18.3`** → `92051164774f8894918feb68e808fb22807602d9` (tag object verified with `git cat-file -t` = `tag`); previous `staging-2026.12.18.2` → `f649b6f` |
| Deploy receipt | `/srv/drpargal/staging/receipts/20261218T171032Z-staging-2026.12.18.3.json` — `action: deploy`, `tag: staging-2026.12.18.3`, `commit: 9205116…`, `image_tag: stg-staging-2026.12.18.3`, images api `sha256:62e2682a…`, worker `sha256:c9fa7c51…`, admin `sha256:e167f48b…`, `static.index_sha256: 3d5c442df937bda9650fb808721a9ee6a0c5135efc8449eebd2513f462b5888f`, `health: {live: 200, ready: 200}`, `previous_tag: staging-2026.12.18.2`, `deployed_at: 2026-12-18T17:10:32.689552+00:00`; `/srv/drpargal/staging/current` = `staging-2026.12.18.3` |
| Bundle identity | `/srv/admin/index.html` sha256 `3d5c442d…` **== fresh build** of `9205116`; assets `index-cQAGQyN1.js` sha256 `f78da22b…` and `style-DFCi7cP0.css` sha256 `8b7f9466…` **== fresh build**; no HTML asset mismatch |
| Health / services | Loopback `/health/live` **200**, `/health/ready` **200**; dashboard origin `Host: dashboard.ahmedsaleh.pro` `/` **200** and `/health/live` **200**; `drpargal-stg.service` and `drpargal-stg-tunnel.service` **active + enabled**; `scripts/verify-state.sh` **PASS** |
| Edge / gate (read-only) | `https://dashboard.ahmedsaleh.pro/` **302** → Cloudflare Access; `https://staging.ahmedsaleh.pro/health/live` **302** → Access; `https://pargal.ahmedsaleh.pro/` **200** (5,449 bytes); `https://pargal.ahmedsaleh.pro/admin` **404** (legacy admin absent); loopback `/v1/admin/overview` **403 `GATE_REQUIRED`** (fails closed) |
| Migrations | **None** in `bd219f0..9205116`; deploy ran the unchanged migration set; no schema rollback constraint |
| Rollback | Previous tag `staging-2026.12.18.2` (`f649b6f`). Rollback command: `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.3 bash infra/scripts/deploy-staging.sh staging-2026.12.18.2`. Pre-deploy snapshot of `/srv/admin` and `current` kept at `/root/.hermes/cache/scratch/dpa-otp-redesign/predeploy-20261218.2/` (old index `83b9367b…`); deploy script rebuilds static from the tag, no DB migration to reverse. Same script, no downtime window beyond normal compose recreate; `staging.env` tag line is rewritten by script (mode 0600 retained) |
| Deployed-bundle probe | Deployed `/srv/admin` served through the stub on 127.0.0.1:4190 and exercised without owner credentials or real codes: `usability.json` **60 layout / 40 state / 16 parser / 5 races / 15 surfaces / 7 privacy / 84 button-sweep / 16 topbar / 8 focus / 2 keyboard / 6 zoom / 4 forced-colors / 5 motion, 0 failures, 16 shots**; `action-labels.json` **36 states / 0 failures** |
| Graphify | Rebuilt code-only on clean `9205116` (`extract . --code-only --force --no-cluster` + `cluster-only . --no-label`): **3,495 nodes / 7,906 links / 193 communities**, `built_at_commit 92051164774f…`; delta vs `71960c7` baseline 3,414 / 7,642 / 185 = **+81 nodes / +264 links / +8 communities**; new OTP symbols present (`OtpCode`, `OtpCodeHandle`, `OtpVerifyOutcome`, `OtpAction`, `OtpPhase`, `ParsedOtpText`, etc.); 229 code files scanned, `.css` blind spot unchanged; graph ignored by git |
| Records | `docs/STATE.md`, `docs/SESSION-HANDOFF.md`, `CHANGELOG.md` updated in the post-deploy docs close-out PR |

### 4.2 Owner re-check steps (no owner credentials or real codes were used by the agent)

1. Open `https://dashboard.ahmedsaleh.pro/` behind the existing single-owner Access gate. Sign in with your own account and your own authenticator; **do not share the real TOTP code with the agent**.
2. **Sign-in step 2:** confirm the compact Paste/لصق pill sits inline-end in the confirmation-code label row (mirrored correctly in Arabic), six LTR cells fit the card at 320/360/390, and the helper line leaves the Continue button fixed when it changes.
3. On step 2, copy a valid 6-digit code in one of the accepted forms (`123456`, `123 456`, `123-456`; Arabic-Indic digits also accepted) and click **Paste**: cells fill left-to-right, verification starts automatically once, the pill and cells lock with progress on Continue, and you enter the dashboard after the success check. Repeat with a manual keyboard paste.
4. Copy unrelated text containing six digits (`abc 123456`) → click Paste: expect the clipboard-invalid message, no fill, no request, existing cells preserved. Block clipboard permission for the site and click Paste → expect the clipboard-denied message, typed digits preserved. Type six digits manually and press Continue with a wrong code (`000000`) → one shake, danger borders, cleared cells, focus on the first cell, invalid-code message. Check arrow/Home/End/Backspace behaviour on the cells in both English and Arabic.
5. **Step-up modal:** on `/reports` click **Export CSV**; before confirming press Cancel/Escape (closes, no request) and reopen; copy your real TOTP code and use the modal Paste pill or keyboard paste → verification starts automatically once, Cancel/Escape are locked while verifying, the export downloads once, and the modal closes only after success. A wrong manual code shows the invalid state; a network/offline failure retains the code with warning styling and no “wrong code” claim. For error truth after a valid code, open a plan with an active subscription → Edit and confirm with a valid code; if the action is refused, the confirmation closes successfully and the action error appears separately, never as an invalid code.
6. **Enrolment:** `/enrol` is behind its existing closed-enrolment gate; if you have an open enrolment link, paste a valid code while both passwords are empty/short/mismatched → the code stays filled, focus lands on the first incomplete password field, and no request is sent; with two matching 12+ character passwords the paste auto-submits once. If enrolment is not reachable for you, treat that surface as stub-verified only.
7. **Action buttons one line:** in English and Arabic, light and dark, at 320/360/390 widths, check **Students → Grant access**, **Plans → Edit**, **Settings → Revoke sessions** each render on one line with no horizontal page overflow; also check a long label does not push outside its card.
8. **Accessibility modes:** zoom the browser to 200% on sign-in step 2 and step-up — no horizontal scroll, controls remain reachable; with OS reduced motion enabled confirm no cell stagger, shake or check scale (colour/icon/text remain); with forced colours/high contrast confirm focus and danger states remain visible.

### 4.3 Not verified in this close-out

- Real owner-authenticated browser/TOTP clicks were **not** performed by the agent (explicitly reserved for the owner); the live edge is verified only for gate closure and health/landing/legacy endpoints.
- Live `/enrol` is not reachable without an open enrolment link; its behaviour is proven on the deployed bundle against the synthetic stub only.
- Real OS clipboard permission prompts and password-manager autofill UI were simulated through browser permissions/events, not exercised with a real password manager; the attribute placement (`one-time-code` on the first cell only, `off` on the other five) and input-event handling are verified in DOM receipts.
- Rate-limit enforcement is verified on the stub response path only; no live rate-limit attempt was made against staging.
- Monitor timer health and a live restore drill were not rerun for this deploy (no migration or backup change); `scripts/verify-state.sh` and service/health/gate checks passed.

