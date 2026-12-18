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
`tools/receipts/run-all.sh`.

## 2. Integrated confirmation component

*(Filled after implementation and verification.)*

## 3. Evidence

*(State matrix, parser, race, responsive, themes, languages, zoom, reduced motion, contrast/parity/
visual/motion/performance/usability receipts, gates, deploy, owner re-check steps, not verified.)*
