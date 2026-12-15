# D1 — Dashboard design system specification (proposal)

**Date:** 2026-12-12 (Africa/Cairo).
**Status:** **Proposed for owner approval.** No dashboard implementation has started. This document,
the discussion record, the token prototype and the eight review images are the D1 deliverable.
**Scope:** visual language, tokens, components, responsive rules, motion, performance, accessibility
and the sign-in/session UX for the protected dashboard at `dashboard.ahmedsaleh.pro`.
**Out of scope:** backend/auth implementation, gate mechanism, mobile-confirmation provider, audit
storage, production deploy. Those are Increment 6 and security work.

**Evidence grades:** OBSERVED (run and read here), SOURCE-DERIVED (file/line or URL), INFERRED
(reasoned), RECOMMENDED (judgement). The full critique and rejected alternatives are in
`docs/design/D1-DISCUSSION-2026-12-12.md`.

**Base identity:** the frozen landing-family design-token set v3.0.0, content hash
`bb71be995733ce58` (the landing project's `packages/design-tokens/src/index.ts`; that repository's
own identifiers are not renamed here). This specification is an **additive dashboard layer**, not a
second palette.

---

## 1. The contract this design must satisfy

| ID | Ruling | Consequence in this spec |
|---|---|---|
| D1-R1 | Separate protected site; exactly two owners, both full owners; gate before sign-in | No role switcher, no "team" surfaces, no public account creation |
| D1-R2 | Email + password + mobile confirmation | Sign-in is step 1 of 2; no remember-device; no extra security cards |
| D1-R3 | Seven sections: overview, students, payments, courses & lectures, subscriptions & plans, reports, settings | Sidebar has exactly seven destinations; no invented sections |
| D1-R4 | Landing identity: warm cream, deep teal-green, bronze, arch mark, rounded cards, small labels; dark is near-black deep green with mint, only lightness changes | One component tree; theme changes tokens only; no dark-only components |
| D1-R5 | Arabic and English, RTL and LTR, light and dark, same components, responsive, tables become cards, large targets | Logical properties; 48 px targets; table-to-card below 768 px |
| D1-R6 | Idle lock 15 minutes; absolute session cap 8 hours; step-up mobile confirmation for sensitive actions; every sensitive action audited by name | Session copy in the sign-in card; no extension mechanism is invented |
| D1-R7 | Frosted glass only on top bar, sidebar, modals, sign-in card, video controls; never tables, forms, dense lists | Five allowed surfaces; enforced by the render audit |

These are fixed. This round does not re-open them.

---

## 2. What this system changes from the reviewed directions

The observed failures in the frozen mockups (details and file references in the discussion record):

1. **Modes were not one design.** The light and dark sign-in captures of direction B contain
   different content and controls: the dark one adds a "keep session for 30 minutes" secondary
   button, changes the brand subline from "employees" to "payments", changes "since 2024" to "since
   2026", and mixes Arabic-Indic and Latin digits.
2. **Content was invented.** `ahmed@example.com`, a masked `+20 100 ••• 7742` number, and a
   "since 2024" badge appear in a screen where the owner had specified only email, password and
   mobile confirmation.
3. **Glass and clutter were used as character.** Extra cards and a second security note added weight
   without adding a decision or an action.
4. **The three directions each invented a component vocabulary.** A (ledger), B (cards) and C
   (console) cannot share components, so choosing "a mix" would have created three systems.

This specification answers with one rule: **the component tree is identical in every mode and
direction; only semantic token values change.** The render audit proves it: light/dark DOM, text and
geometry are identical, maximum geometry delta 0.00 px (`receipts/parity-2026-12-12.json`).

---

## 3. Token architecture

### 3.1 Shape and source

- One source of truth for colour, type, space, radius, material, motion and layout.
- Prototype source: `design/d1/system/tokens.css` (sha256 `fc75ca0f83696a15…`).
- The dashboard extension adds **14 colour roles** to the 17 frozen base roles: **31 colour roles
  total**. Twelve are the dashboard roles listed in §3.2; `focus-on-primary` and `video-scrim` were
  added to close the accessibility review (§5.5).
- `:root` defines **115 variables**; `html[data-theme='dark']` overrides **40** (31 colours, 4 glass,
  2 ambient, 3 elevation). **75** variables are theme-invariant (type, space, radius, motion, layout).
- **Every component consumes variables; no raw hex, rgba, px colour or font family in component
  CSS.** Theme is selected by `html[data-theme]`; direction by `html[dir]`; language by
  `html[lang]`. No component may branch on theme.
- When this is merged into `packages/design-tokens`, the extension bumps the version and records the
  old → new hash; the existing colour values remain pinned by test.

### 3.2 Colour roles (light / dark)

| Role | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F7F4ED` | `#0C1211` | Page canvas |
| `surface` | `#FFFDF7` | `#131A18` | Cards, panels, tables |
| `surface-raised` | `#FFFFFF` | `#1A2320` | Inputs, record cards, menus |
| `border` | `#DED6C6` | `#2A3532` | Decorative dividers, card edges |
| `border-control` | `#7C7462` | `#7E8C88` | Input/button boundaries (≥3:1) |
| `text` | `#171A17` | `#F1F5F2` | Primary text |
| `text-muted` | `#5B6157` | `#98A5A0` | Secondary text, labels |
| `primary` | `#12594A` | `#63C9A8` | Primary action, active nav, chart series 1 |
| `primary-text` | `#FFFFFF` | `#04211A` | Text on primary |
| `accent` | `#8A5E1E` | `#E3A85C` | Arch mark, section rules, chart series 2 |
| `success` | `#1B6B45` | `#5FD08E` | Paid/success text and icon |
| `warning` | `#7A5200` | `#E9C25E` | Pending/warning text and icon |
| `danger` | `#992B2B` | `#F27C7C` | Failed/destructive text and icon |
| `overlay` | `rgba(23,26,23,.55)` | `rgba(0,0,0,.66)` | Modal/drawer scrim |
| `focus` | `#12594A` | `#63C9A8` | Focus ring |
| `tint` | `#ECECE5` | `#101B19` | Hover wash, table header wash |
| `track` | `#D7DED6` | `#182C26` | Progress tracks |
| `primary-hover` | `#0E4A3D` | `#7ED9BC` | Primary button hover |
| `primary-pressed` | `#0A3A30` | `#8FE3C8` | Primary button pressed |
| `primary-soft` | `#E4EDE8` | `#14231F` | Active nav, subtle primary wash |
| `success-soft` | `#E7F2EB` | `#12251B` | Paid pill background |
| `warning-soft` | `#F7EFDD` | `#2A2113` | Pending pill, attention callout |
| `danger-soft` | `#F8E9E8` | `#2A1717` | Failed pill, destructive wash |
| `skeleton` | `#EDE8DC` | `#1D2724` | Loading placeholder |
| `chart-1` | `#12594A` | `#63C9A8` | Current-period series |
| `chart-2` | `#8A5E1E` | `#E3A85C` | Previous-period series (dashed) |
| `brand-panel` | `#0F4A3D` | `#0A1F1A` | Sign-in brand panel |
| `on-brand` | `#FFF8E9` | `#EAF2EC` | Text on brand panel |
| `on-brand-muted` | `#C8D8D0` | `#9FB5AC` | Secondary text on brand panel |
| `focus-on-primary` | `#FFFFFF` | `#04211A` | Focus ring on a primary fill (≥3:1) |
| `video-scrim` | `rgba(0,0,0,.60)` | `rgba(0,0,0,.60)` | Mandatory fill under video controls |

### 3.3 Material tokens

| Token | Light | Dark |
|---|---|---|
| `glass-panel` | `rgba(255,253,247,.72)` | `rgba(19,26,24,.74)` |
| `glass-panel-strong` | `rgba(255,255,255,.82)` | `rgba(26,35,32,.84)` |
| `glass-rim` | `rgba(255,255,255,.85)` | `rgba(255,255,255,.07)` |
| `glass-edge` | `rgba(23,26,23,.09)` | `rgba(255,255,255,.08)` |
| `ambient-1` | `rgba(228,237,227,.85)` | `rgba(18,50,42,.85)` |
| `ambient-2` | `rgba(244,230,206,.80)` | `rgba(46,33,19,.75)` |
| `material-blur` | `20px` | `20px` |
| `material-saturate` | `1.6` | `1.6` |

The ambient field is two fixed radial gradients (plus a third behind the sign-in card), painted with
gradients, not filters. A blur over a flat colour reads as a grey box; the field gives the material
something to refract. It mirrors under RTL with `transform: scaleX(-1)`.

### 3.4 Type, space, radius, elevation, motion, layout

- Type: 11 sizes, 5 line-height roles, 4 weights, 5 tracking roles in this layer (the frozen base
  carries 6, including `display` and `hero`), Arabic scale 1.06/1.12/0.
- Space: 4 px base, 11 steps (0,4,8,12,16,20,24,32,40,48,64). No off-scale spacing.
- Radius: 4, 10, 14, 22, 28, 999. Cards 22; auth card 28; inputs/buttons 14; pills 999.
- Elevation: 3 levels; light uses border + shadow, dark uses an inset top highlight + shadow.
- Motion: 8 durations (0,90,140,180,240,280,320 ms; plus 160 exit) and 4 easings.
- Layout: content max 1120, page max 1200, sidebar 272 (248 at ≤1279), top bar 64, target 48,
  ring 2 + 2 offset.

---

## 4. Typography and numerals

### 4.1 Families and scale

- **Arabic:** IBM Plex Sans Arabic (400/500/600/700), self-hosted, `unicode-range` limited to Arabic.
- **Latin:** Inter (400/500/600/700), self-hosted, Latin range only.
- **Mono:** system monospace, only for machine identifiers; never for Arabic prose.
- No serif and no naskh display face: the landing family is Plex + Inter. A second display face
  would be a second identity, not a dashboard refinement.

| Role | Latin | Arabic | Weight | Line-height |
|---|---|---|---|---|
| Page title | 32 / 24 mobile | 32 / 24 | 600 | 1.15 / 1.30 |
| Panel title | 16 | 16 | 600 | 1.40 |
| Auth title | 28 / 24 | 28 / 24 | 600 | 1.25 / 1.40 |
| Brand quote | 40 | 40 | 600 | 1.25 / 1.45 |
| KPI value | 30 / 25 | 30 / 25 | 600 | 1.10 / 1.25 |
| Body / UI | 14 | 14 | 400/500 | 1.65 |
| Table | 13 | 14 | 400 | 1.45 |
| Small | 12 | 12 | 400/500 | 1.50 |
| Label / caption | 12 | 12 | 600 | 1.40 |
| Data / time | 13 | 13 | 600 | 1.40 |
| Legal | 11 | 11 | 400 | 1.60 |

### 4.2 Arabic rules

- Arabic sets **6% larger** and **12% more leading** than Latin, inherited from the frozen tokens.
- **Zero letter-spacing** on Arabic. Negative tracking breaks joins; the small-caps label style is
  Latin only. Arabic labels use size, weight and colour for hierarchy.
- No synthetic bold or italic. The four weights are real files.
- Line length: 60–72 characters for prose; dashboard copy stays under 70.
- Bidi: numbers, currency and dates are isolated with `unicode-bidi: isolate` where they meet Arabic
  text; never rely on the bidi algorithm alone for a currency suffix.
- Numerals: **Arabic-Indic (٠١٢٣) for `ar-EG`, Latin (0123) for `en`**, chosen explicitly through
  `Intl.NumberFormat`/`DateTimeFormat`. W3C ALReq lists Egypt in the Arabic-Indic numeral region.
  Rejected: Latin-only in Arabic (contradicts the locale and the prior UI); mixed digits (the
  observed defect). Currency is `ج.م` in Arabic and `EGP` in English. Dates use `ar-EG` / `en-GB`.
- Units and percentages: `٪` in Arabic, `%` in English; a space before the currency, none before the
  percent.

---

## 5. Material: where glass is allowed, and where it is forbidden

### 5.1 Allowed — five surfaces only

| # | Surface | Material | Notes |
|---|---|---|---|
| 1 | Top bar | `glass-panel` | 64 px, 1 px `glass-edge` bottom, inset rim |
| 2 | Sidebar | `glass-panel-strong` | Full height, lots of text, so the stronger panel |
| 3 | Modal / dialog | `glass-panel-strong` | Panel only; the scrim is solid `overlay`, no blur |
| 4 | Sign-in card | `glass-panel` | Form controls inside are opaque; the card may be thinner |
| 5 | Video controls | `video-scrim` + 20 px blur | Not `glass-panel`: a light panel over a white frame cannot carry a white glyph. The scrim is the fill; blur is the material. Only in the player surface, never the dashboard content |

### 5.2 Forbidden

- Tables, table headers, rows, forms, inputs, selects, checkboxes, dense lists.
- Content cards, KPI cards, chart panels, the Today panel, payment cards.
- Toasts, tooltips, pagination, status pills, empty states, skeletons, banners.
- Nested glass (glass inside glass).
- Animated blur radius, animated `backdrop-filter`, `will-change: backdrop-filter` outside an
  animation.
- **Text on a `track`.** The track is a graphical object; the progress fill is measured at 3:1, the
  track is never a text background.
- **`track` or a semi-transparent primary wash inside a glass surface.** On glass the only permitted
  wash is `tint` at 55–80% (measured at 80%).
- **`border-control` on a primary fill.** A boundary on primary uses `primary-text`; a focus ring
  there uses `focus-on-primary`.
- **A third blurred surface in any state**, including a modal over the desktop shell.

### 5.3 Budget and fallbacks

- **Max 2 visible blurred surfaces in any state.** Current screens use 2 on desktop (sidebar + top
  bar), 1 on mobile (top bar), 1 on sign-in. When a modal opens over the desktop shell the sidebar's
  blur is suppressed, so the modal is the second surface, never a third.
- Panel alpha is 0.72/0.82 in light and 0.74/0.84 in dark. The proof covers those values; a sweep
  from 0.68 to 0.84 keeps the worst glass text pair at or above 5.29:1, so small alpha drift does
  not silently cross AA. Above 0.90 the ambient field stops reading (visual judgement, not a
  contrast measurement).
- Blur radius 20 px, saturation 1.6; no larger radius on dashboard surfaces.
- `@supports not (backdrop-filter)` → opaque `surface-raised`, no transparency.
- `prefers-reduced-transparency: reduce` → opaque `surface-raised`.
- `prefers-contrast: more` → opaque `surface-raised` + `border-control`.
- The mobile sidebar is a closed drawer by default, so a phone composites one blurred surface, not
  two.

### 5.4 Measured glass cost

OBSERVED, `receipts/glass-cost-2026-12-12.json`; headless Chromium, software rasterisation, 4× CPU
throttle, 3 runs, median, 3-second scroll over the real overview route:

| Viewport | Glass | p95 frame | Dropped >25 ms | Long tasks |
|---|---|---:|---:|---:|
| 1024 | on (sidebar + top bar) | 33.2 ms | 5.2% | 0 |
| 1024 | off (opaque) | 16.7 ms | 0% | 0 |
| 390 | on (top bar only) | 16.7 ms | 0% | 0 |
| 390 | off | 16.7 ms | 0% | 0 |

This is a **worst-case proxy**, not a phone measurement: the host has no GPU passthrough. It shows
the shape of the cost: two large blurred layers at 1024 software raster double the p95 frame time;
one top-bar layer at phone width costs nothing measurable. That is why the mobile shell never keeps
the sidebar open, and why no content surface is glass.

### 5.5 Accessibility review closure (2026-12-12)

The accessibility review returned **BLOCK on the glass material as written** and named 31 failures in
its 728-composite matrix. Five causes were named. Each is closed below by a token addition or a
narrowed rule, and re-measured by `contrast.mjs` (278 pairs, 0 failures).

| # | Objection (reviewer's measured value) | Closure | Re-measured |
|---|---|---|---|
| 1 | `focus` aliased to `primary` → focus ring on a primary fill 1.00:1 both modes | New `focus-on-primary`; any ring on a primary fill uses it | 8.22:1 light / 8.44:1 dark (≥3:1) |
| 2 | `accent` text on `track` 4.14:1 light (below 4.5) | Rule: `track` is a graphical object; no text sits on it | Progress fill `primary` on `track` 6.00:1 light / 7.32:1 dark (≥3:1); text-on-track excluded by rule |
| 3 | `tint`/`track` documented as alpha washes but emitted as opaque hexes flattened against `bg` | Documentation corrected: both are opaque tokens equal to a 5%/14% primary wash over `bg`; `track` is never used on glass; on glass only `tint` at 55–80% is permitted | 80% tint over glass, all 7 text roles: worst 4.89:1 light / 6.54:1 dark |
| 4 | `border-control` on a primary fill 1.77:1 light / 1.74:1 dark | Rule: controls never sit on a primary fill; a boundary there uses `primary-text` | `border-control` on surface 4.56/5.04; `primary-text` on primary 8.22/8.44 |
| 5 | Video controls over an arbitrary frame unprovable; no scrim token | New `video-scrim`; video controls are scrim-fill + blur, not a light glass panel | White glyph 5.74:1 over a white frame and 21.00:1 over a black frame |

Also narrowed: **max 2 blurred surfaces in any state** (the reviewer's cap; the measured cost is in
§5.4), with a modal replacing the shell blur instead of adding to it.

The reviewer's 728-composite script is not in the repository, so its exact 31 failures cannot be
re-run here. The five named causes are re-derived from its enumerated pairs and measured
individually; the closure is this rule set plus the 278-pair proof, not a rerun of that script.

---

## 6. Layout and responsive rules

### 6.1 Shell

- App grid: `sidebar 272px | main`; sidebar sticky, full height; top bar sticky within main.
- Page inner max 1120 px, centred; page padding 24/32 desktop, 16 mobile.
- Content grid: 4 KPI columns; chart 1.9fr + Today 1fr; full-width table.
- One container only: header, page and footer share the same max width and gutter.

### 6.2 Breakpoints

| Width | Sidebar | KPI | Content | Table |
|---|---|---|---|---|
| ≥1280 | 272 full | 4 | chart + Today | table |
| 1100–1279 | 248 full | 4 | chart + Today | table |
| 1024–1099 | 248 full | 4 | stacked | table |
| 768–1023 | drawer (closed) | 4 | stacked | table |
| 480–767 | drawer | 2×2 | stacked | cards |
| 360–479 | drawer | 2×2 | stacked | cards |
| <360 | drawer | 1 column | stacked | cards |

The phone breakpoint is 390 × 844 in the review images. A 320 px audit is still required before
Increment 6 acceptance.

### 6.3 Table → card mapping

Below 768 px every data table becomes a record card. The same record, same fields, same status
component:

| Table column | Card position | Priority |
|---|---|---|
| Student / identity | Top start, 14/600 | 1 |
| Amount | Top end, 15/600, tabular | 1 |
| Plan | Meta line, 12 | 2 |
| Method | Meta line, 12 | 2 |
| Date | Meta line, 12 | 2 |
| Status | Bottom start, pill 12 | 1 |
| Row actions | Bottom end, 48 target | 3 |

No horizontal scrolling for primary records. A future audit/log table may use a sticky first column
only if it is explicitly out of the record-card rule and approved.

### 6.4 Touch targets

- Minimum **48 × 48 px** for every standalone control (button, input, nav item, icon button,
  panel link, table row action).
- Inline text links inside a paragraph are exempt (WCAG 2.5.8 inline exception), but standalone
  "Review" links get 44 px minimum.
- 8 px minimum spacing between adjacent targets.

---

## 7. Component inventory and states

36 components. Every component is one implementation; variants are props, not forks.

| # | Component | Variants / sizes | Required states |
|---|---|---|---|
| 1 | AppShell | desktop / drawer | default, nav-open |
| 2 | Sidebar | full / drawer | default, open, closed |
| 3 | SidebarItem | default / current | default, hover, focus, pressed, current |
| 4 | BrandLockup | full / mark-only | default (no interactive state) |
| 5 | TopBar | glass / opaque fallback | default, scrolled |
| 6 | SearchField | 48 | default, hover, focus, filled, disabled, loading |
| 7 | LanguageToggle | text button 48 | default, hover, focus, pressed |
| 8 | ThemeToggle | icon button 48 | default, hover, focus, pressed |
| 9 | AvatarButton | 48 | default, hover, focus, pressed |
| 10 | PageHeader | title + action | default, mobile icon-action |
| 11 | Button | primary / secondary / ghost; 48 | default, hover, focus, pressed, disabled, loading |
| 12 | IconButton | 48 | default, hover, focus, pressed, disabled |
| 13 | KpiCard | 4-up / 2-up / 1-up | default, loading, stale |
| 14 | Panel | default / table | default, loading, empty, error |
| 15 | PanelHeader | title + link | default, link focus |
| 16 | Chart | line + area, 2 series | default, loading, empty, error, reduced-motion |
| 17 | ScheduleList | 3–5 rows | default, empty, loading |
| 18 | Callout | warning / info / danger | default, action focus |
| 19 | DataTable | 5 columns | default, hover row, sorted, loading, empty, error |
| 20 | RecordCard | table transform | default, pressed, loading, empty |
| 21 | StatusPill | paid / pending / failed / muted | default (non-interactive) |
| 22 | Pagination | 48 buttons | default, hover, focus, current, disabled |
| 23 | Modal | 560 max, glass | enter, exit, loading, error, destructive |
| 24 | Drawer | 320 max, glass | enter, exit, scrolled |
| 25 | Toast | success / error / info | enter, visible, exit, paused |
| 26 | Tooltip | text only | hidden, visible |
| 27 | TextField | email / password / search | default, hover, focus, filled, invalid, disabled, read-only |
| 28 | OtpField | 6 cells | default, focus, filled, invalid, expired, resend |
| 29 | Select | native/custom | default, open, selected, disabled, invalid |
| 30 | ChoiceControl | checkbox / radio / switch | default, hover, focus, checked, disabled, invalid |
| 31 | EmptyState | icon + title + action | default |
| 32 | Skeleton | text / card / table | default, reduced-motion |
| 33 | InlineBanner | info / warning / danger | default, dismiss |
| 34 | VideoControls | glass | default, hover, focus, playing, buffering |
| 35 | BottomBar | 4 destinations + More; phone only (<768) | default, current, pressed, focus, More-open; safe-area inset; hidden ≥768 |
| 36 | FixedActionBar | labelled primary action; phone only (<768) | default, pressed, focus, disabled, loading; hidden when a modal or the More sheet is open |

The two mobile components are the 2026-12-15 rulings, not variants of existing components:

- **BottomBar (#35)** is the R-1 four-destination bar plus More. It is not a second sidebar: the
  destination list is the same list the sidebar and the More sheet read, so the surfaces cannot
  drift. It is absent at 768 px and above.
- **FixedActionBar (#36)** is the R-6 fixed labelled action. It exists only on the four sections
  listed in the approval record §3.6 (Students, Payments, Courses & lectures, Subscriptions &
  plans) and is absent on Overview, Reports and Settings.
- On a section with a FixedActionBar, it is the only primary action below 768 px; PageHeader's
  primary action is hidden there. On a section without one, PageHeader keeps its action where one
  exists, and the `mobile icon-action` variant is allowed only for a read-only or secondary action.
  No section shows two primary actions at the same breakpoint (approval record §5, M-1).
- §6.2's drawer-only mobile navigation line is superseded by the approval record §4 (R-1); the
  drawer remains the More sheet and the desktop/tablet sidebar mode.

### 7.1 Global state rules

| State | Rule |
|---|---|
| Hover | Background wash `tint` at 55–80%; measured worst 4.89:1 on glass; no layout shift; 140 ms |
| Focus-visible | 2 px `focus` ring, 2 px offset; 3:1 against adjacent colours |
| Pressed | Background moves one step darker (`primary-pressed` or `tint`); 90 ms; no scale |
| Disabled | 45% opacity, `cursor: not-allowed`, no hover; boundary still visible |
| Loading | In-button 16 px spinner; `aria-busy`; width does not change |
| Invalid | `border-control` → `danger`; 12 px error below; icon + text, not colour alone |
| Selected/current | `primary-soft` background + `primary` text; nav adds 3 px bronze bar |
| Boundary on primary | `primary-text` only (8.22:1 light / 8.44:1 dark); `border-control` is forbidden on a primary fill |
| Focus on primary | `focus-on-primary` ring; 8.22:1 / 8.44:1 measured, minimum 3:1 |
| Empty | One icon, one sentence, one action; no fake data |
| Error | What failed, what to do, one retry; no stack trace |

### 7.2 Exact controls

- Button: 48 high, 14 radius, 20/24 horizontal padding, 14/600 label; icon 16.
- Icon button: 48 × 48, 10 radius, 20 icon.
- Input: 48 high, 14 radius, 44/16 padding (icon start), 14 text.
- Textarea: min 96, 14 radius, 16 padding.
- Status pill: 28 high, 999 radius, 12/600, 12 icon.
- Table row: 56–64 high; header 40; cell padding 12/20.
- Modal: 560 max width, 28 radius, 24 padding; footer actions 48.
- Drawer: min(320, 86vw), full height, 24 padding.
- Toast: 320 max, 14 radius, 16 padding, 12 text.

---

## 8. Motion system

Motion is functional. No animation may delay an interaction, and no animation exists for decoration.

| Class | Purpose | Duration | Easing | Property |
|---|---|---:|---|---|
| Press feedback | Confirm the touch | 90 ms | standard | background-color |
| Hover / focus | Show the target | 140 ms | standard | background-color, border-color |
| Disclosure | Open a menu/select | 180 ms in / 160 out | enter / exit | opacity + 4 px translate |
| Modal | Establish a new layer | 240 ms in / 160 out | enter / exit | opacity + 8 px translate |
| Drawer | Bring navigation in | 280 ms in / 200 out | emphasized / exit | translate only |
| Theme change | Signal the appearance change | 180 ms | standard | colour crossfade; no layout |
| Language/direction | Signal the swap | 120 ms opacity | standard | content opacity; mirror is instant |
| Data refresh | Show new values without a jump | 160 ms | standard | opacity crossfade |
| Toast | Announce, then leave | 200 ms in / 160 out; 5 s | enter / exit | opacity + 12 px translate |
| Page route | Orientation | 200 ms | standard | opacity only |

**Prohibited:** scroll-reveal, parallax, count-up numbers, chart draw-in, skeleton shimmer,
animated blur radius, hover lift on cards, page slides, autoplay motion.

**Reduced motion:** `prefers-reduced-motion: reduce` → all durations 0.01 ms, no transforms, drawer
and modal appear instantly, `scroll-behavior: auto`. The content remains fully usable; no action
depends on an animation completing.

**Performance rules:** animate only `transform` and `opacity`; never `width`, `height`, `top`,
`left`, `filter` or `backdrop-filter`; at most two simultaneous animated elements; `will-change`
only for the duration of an animation and removed afterwards.

**Verification (Increment 6):** enumerate `document.getAnimations()` after each interaction; assert
durations ≤ 320 ms, no infinite animations except a loading spinner, and a reduced-motion pass with
zero transform animations.

---

## 9. Performance budget and proof

### 9.1 Budget

| Metric | Budget | Profile |
|---|---|---|
| LCP | ≤ 2.5 s p75 | Moto G Power, Slow 4G |
| INP | ≤ 200 ms p75 | same |
| CLS | ≤ 0.1 | same |
| TBT | ≤ 200 ms lab | Lighthouse mobile |
| Long tasks | ≤ 50 ms; none > 100 ms in an interaction path | lab |
| Interaction frame | p95 ≤ 16.7 ms target; 33.3 ms hard ceiling; no frame > 50 ms | 390 profile |
| JS (route) | ≤ 180 KB gzip | built artifact |
| CSS | ≤ 45 KB gzip | built artifact |
| Fonts | ≤ 220 KB first screen | subset, self-hosted |
| Total transfer | ≤ 450 KB gzip first route | built artifact |
| Glass | ≤ 2 visible blurred surfaces in any state; 20 px blur; no animation | render audit |
| Images | no bitmap brand assets; SVG icons inline | build |

The soft target is 16.7 ms; the hard ceiling is 33.3 ms p95 on the low-end phone profile. The
1024/software probe sits at the hard ceiling with two glass layers, which is why the phone profile
ships one.

### 9.2 Proof protocol

1. **Contrast:** `contrast.mjs` — 278 pairs, 0 failures (section 10).
2. **Static parity:** `render.mjs` — 8 images; DOM/text/geometry identical; no overflow; targets
   ≥44; glass confined to allowed surfaces.
3. **Glass cost:** `perf.mjs` — glass on/off, 3 runs, 4× CPU, 390 and 1024.
4. **Increment 6 acceptance:** Lighthouse mobile (Moto G Power preset), 5 runs, median, LCP/INP/
   CLS/TBT thresholds; the same Playwright scroll probe on the real route; a physical low-end
   Android device with Chrome remote debugging (owner-provided; the current POCO X3 GT is mid-range
   and is not a substitute). Receipts are JSON, stored with the build.
5. **Field:** RUM p75 after launch; lab is a gate, not a substitute for the field.

**Not proven here:** real-device frame time, real font subset sizes, real route JS/CSS weight,
field INP. Those are Increment 6 gates.

---

## 10. Accessibility

**Target:** WCAG 2.2 AA, plus 2.3.3 Animation from Interactions (AAA) as the motion rule.

### 10.1 Measured contrast proof

Source: `receipts/contrast-2026-12-12.{json,md}`. **278 pairs, 0 failures** (139 per mode).

| Pair | Light | Dark | Minimum |
|---|---:|---:|---:|
| `text` on `bg` | 15.98 | 17.19 | 4.5 |
| `text` on `surface` | 17.25 | 16.05 | 4.5 |
| `text-muted` on `surface` | 6.27 | 6.92 | 4.5 |
| `primary` on `surface` | 8.08 | 8.79 | 4.5 |
| `accent` on `bg` | 5.17 | 9.03 | 4.5 |
| `border-control` on `surface` | 4.56 | 5.04 | 3.0 |
| `focus` on `bg` | 7.49 | 9.41 | 3.0 |
| `primary-text` on `primary` | 8.22 | 8.44 | 4.5 |
| `success` on `success-soft` | 5.66 | 8.34 | 4.5 |
| `warning` on `warning-soft` | 6.05 | 9.31 | 4.5 |
| `danger` on `danger-soft` | 6.51 | 6.45 | 4.5 |
| `on-brand-muted` on `brand-panel` | 6.86 | 7.91 | 4.5 |

Glass is measured on the composite (panel → ambient stop → page), not on a token pair. Worst
glass-only pairs: **light text 5.33:1, light UI 4.35:1; dark text 6.01:1, dark UI 4.53:1**. The
weakest composites in the system are the modal over its scrim (text 4.57:1, UI 3.73:1, both light)
and the 80% tint wash on glass (4.89:1 light). All are above the 4.5/3.0 thresholds; the full matrix
is 278 pairs. The method is the same as `glass.test.mjs` in the landing token suite.

### 10.2 Other gates

- **Target size:** 48 px standalone controls; measured 0 visible targets below 44 px in the 8
  captures.
- **Focus:** 2 px ring + 2 px offset, 3:1; never removed; focus returns after modal/drawer close.
- **Keyboard:** skip link; logical tab order; Esc closes overlays; focus trap in modal/drawer; table
  sort and pagination keyboard-operable.
- **Screen reader:** one `h1` per page; landmarks; table `caption`; status text + icon (not colour
  alone); `aria-live="polite"` for save/refresh; `aria-busy` for loading.
- **Zoom:** 200% text zoom and 320 px width must not lose content; table cards stack.
- **RTL:** logical properties only; directional icons mirrored; numerals isolated. **Chart time is
  left-to-right in both directions (R-2):** the plot container is `dir="ltr"`, the earliest point
  sits at the left and the latest at the right; axis labels, legends, currency and dates stay
  localized. The plot is never mirrored.
- **Reduced motion/transparency:** both preferences honoured by CSS; the opaque fallback is tested.
- **Manual checks pending:** TalkBack/VoiceOver pass, axe/Lighthouse accessibility, 200% zoom,
  320 px. These are Increment 6 acceptance items, not claims of this round.

---

## 11. Content, i18n and data rules

1. **Every visible string comes from the typed dictionary.** No locale branch inside a component.
2. **No invented domain, badge or security card.** The only domain on a dashboard surface is
   `dashboard.ahmedsaleh.pro`. No `example.com`, no masked phone number, no "since 2024" badge.
3. **Demo data is labelled as demo in the review record, not disguised in the UI.** The eight images
   use synthetic names, amounts and dates; no student data.
4. **Brand forms:** UI and logo use `د. برجل اكاديمي` exactly (no hamza on `اكاديمي`); legal surfaces
   use `أكاديمية الدكتور برجل`; English is `Dr. Pargal Academy`.
5. **Numbers, dates, plurals:** `Intl` with explicit numbering system; money in integer piastres at
   the data layer, formatted for display; no `toFixed` + literal currency.
6. **Audit by name:** every sensitive action writes an audit row with actor, action name, target,
   UTC timestamp, request id and outcome. Action names are stable strings, e.g.
   `student.create`, `student.update`, `payment.verify`, `payment.refund`, `plan.change`,
   `course.publish`, `report.export`, `owner.session.revoke`, `settings.security.update`. The UI
   shows the action name in the step-up confirmation, never a generic "Are you sure?".
7. **Errors:** say what failed, what to do and whether data was saved; never expose a stack trace or
   an account's existence.

---

## 12. Sign-in and session UX

### 12.1 Route sequence

1. **Gate** — a separate minimal route for the two owners. Not shown in the review images; its
   mechanism is a security decision for Increment 6. It must not reveal whether an account exists.
2. **Sign-in** — email + password. One card. No remember-device, no "keep session", no second
   security card.
3. **Mobile confirmation** — six digits, 5-minute expiry, resend after 30 seconds, one-time use.
4. **Dashboard** — session starts only after confirmation.

### 12.2 Card composition

- Eyebrow: `دخول المالكين` with a 14 px bronze rule.
- Title: `تسجيل الدخول`; sub: `أدخل بيانات حسابك، ثم أكّد الدخول من هاتفك.`
- Stepper: `١ الحساب` active, `٢ التأكيد` inactive; 24 px circles, 1 px connector.
- Email and password fields, 48 px, labels above, icons at the inline start, reveal button 48.
- One helper line: phone icon + `بعد كلمة المرور: تأكيد على هاتفك.`
- Primary button: `متابعة`, 48 px, full width.
- One footnote: `قفل تلقائي بعد 15 دقيقة من الخمول · الحد الأقصى للجلسة 8 ساعات.`
- Legal footer: `© 2026 أكاديمية الدكتور برجل` + privacy link.
- Brand panel: arch watermark, lockup, `سجلٌ يُحفظ بعناية.`, one subline, domain at the foot.
- **Below 768 px the brand panel collapses to a compact dark header** carrying the lockup and the
  theme/language controls; the auth card becomes the page. The card component, stepper, fields and
  footer are unchanged, so the phone is the same composition with the brand panel folded into the
  header, not a second sign-in design.
- No owner names on the sign-in surface. The gate is before it; the page still does not profile the
  owners.

### 12.3 Session UI rules

- Idle lock at 15 minutes; absolute cap 8 hours regardless of activity. No extension mechanism is
  invented in this round.
- On lock: return to sign-in with `انتهت الجلسة بسبب عدم النشاط` (or the absolute-cap message).
- Step-up: a modal naming the sensitive action and its target, then mobile confirmation. The modal
  is glass (allowed); its content is opaque; no nested glass.
- Every sensitive action is audited by name; the UI never says "done" before the audit row exists.

---

## 13. Governance and acceptance

### 13.1 Change class

This is a C2 design-system change: it touches the protected design contract, introduces a new token
layer and will alter a public interface. It requires an ADR, a spec (this file), a diagram where a
flow is non-obvious, security evidence for the auth surfaces, and owner approval. No code is merged
before that approval.

### 13.2 Acceptance checklist (D1)

- [ ] Owner approves the direction, the five visual decisions (section 13.3) and the
      mobile-navigation decision (discussion §8.6).
- [ ] Token extension merged into `packages/design-tokens` with a version bump and old → new hash.
- [ ] 278-pair contrast test in CI, 0 failures.
- [ ] Light/dark parity test in CI (DOM, text, geometry) at 390/768/1024/1440.
- [ ] RTL/LTR matrix at 320/390/768/1024/1440 in both themes.
- [ ] Component inventory implemented with the states in section 7.
- [ ] Motion test: durations, reduced motion, no interaction blocked.
- [ ] Performance gate: Lighthouse mobile median and glass probe on the real route.
- [ ] Sign-in/gate/session security spec approved; audit action names fixed.
- [ ] Eight review images replaced by running-screen captures with the same composition.

### 13.3 Five decisions for the owner's eye

1. **Chart time direction:** mirrored RTL (current proposal, time reads right → left) or a
   left-to-right time axis inside an RTL page.
2. **Overview density:** four KPI cards + chart + Today + table (current) or three KPI cards with a
   larger chart.
3. **Sign-in composition:** split brand panel (current) or a single centred card on desktop.
4. **Bronze level:** arch + section rules + active-nav bar + comparison series (current) or arch
   only.
5. **Mobile primary action:** icon-only `+` in the page header (current) or a full-width labelled
   button below the header.

**Mobile navigation is a sixth decision, not a visual variant:** drawer-only or a 4-destination
bottom bar with More. Both options and their trade-offs are in the discussion record §8.6; this
specification describes the drawer-only prototype and does not decide it.

### 13.4 Unverified / not done

- The "second unified round" images are not in the repository; this record relies on the owner's
  verdict for that round.
- The eight images are static captures, not a running dashboard; they do not prove runtime,
  keyboard, screen reader, gate, session or audit behaviour.
- No modal-open or drawer-open state is captured; the modal-over-shell blur suppression in §5.3 is a
  rule, not an image.
- Arabic-Indic numerals are visible in the images, but the images do not prove they are produced by
  `Intl.NumberFormat`/`DateTimeFormat`; the implementation assertion is an Increment 6 test.
- The low-end physical-device measurement is not done; the glass probe is a software-raster proxy.
- Font subset sizes and built JS/CSS weights are estimates, not measurements.
- The gate mechanism, mobile-confirmation provider and audit storage are not designed here.
- No dashboard code, no token merge, no deploy.

---

## Appendix A — Artifact map

| Artifact | Path | Hash / count |
|---|---|---|
| Token prototype | `design/d1/system/tokens.css` | sha256 `fc75ca0f…` |
| Component CSS | `design/d1/system/app.css` | sha256 `15eb6269…` |
| Overview prototype | `design/d1/system/overview.html` | sha256 `5f128597…` |
| Sign-in prototype | `design/d1/system/signin.html` | sha256 `f38c2318…` |
| Behaviour | `design/d1/system/ui.js` | sha256 `a5dd0155…` |
| Icon sprite | `design/d1/system/sprite.js` | sha256 `3870168c…` |
| Contrast proof | `design/d1/system/receipts/contrast-2026-12-12.json` | 278 pairs, 0 failures |
| Parity proof | `design/d1/system/receipts/parity-2026-12-12.json` | 8 cells, max delta 0.00 px |
| Audit | `design/d1/system/receipts/audit-2026-12-12.json` | overflow 0, small targets 0, glass outside 0 |
| Glass cost | `design/d1/system/receipts/glass-cost-2026-12-12.json` | 4 conditions × 3 runs |
| Images | `design/d1/images-2026-12-12/` | 8 PNG, 2× |
| Image manifest | `design/d1/system/receipts/images-2026-12-12.json` | sizes + sha256 |
| Discussion record | `docs/design/D1-DISCUSSION-2026-12-12.md` | this round |

**Reproduction:** `contrast.mjs` has no dependency (Node standard library only). `render.mjs` and
`perf.mjs` require `D1_PLAYWRIGHT_PKG` to point at a Playwright 1.65.0 package directory, because
the package is not a dependency of this repository.
