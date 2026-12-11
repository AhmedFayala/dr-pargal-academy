# D1 — Dashboard design directions and owner rulings

**Date:** 2026-12-11 (Africa/Cairo).
**Status:** D1 is in progress as an **images-only direction review**. The code-based direction build was
stopped on the owner's instruction; the three existing direction mockups are frozen and are not to be
extended. No final design system is selected or merged.
**Owner instruction:** change of plan received 2026-12-11 22:17 EET.

## 1. Owner rulings recorded in this round

These rulings were made by the owner before D1 started and were restated in the D1 instruction. They
are recorded here as the design contract; they are not open for re-litigation.

| ID | Area | Ruling |
|---|---|---|
| D1-R1 | Site and access | The dashboard is a **separate protected site with its own login**. Only **two owners** use it: **Ahmed** and **Mohamed**, both **full owners**. There are no other dashboard roles. |
| D1-R2 | Sign-in | **Email + password + mobile confirmation.** The session **expires on idle**. The mobile-confirmation channel and the idle duration are not yet specified. |
| D1-R3 | Approved sections | **Overview; Students; Payments; Courses and lectures; Subscriptions and plans; Reports; Settings.** These seven are the dashboard's information architecture. |
| D1-R4 | Brand | **Dr. Pargal Academy.** Arabic short form in UI and logo: **د. برجل اكاديمي** (exactly as ruled, `اكاديمي` without hamza). Full Arabic form on legal surfaces: **أكاديمية الدكتور برجل**. English unchanged. The visual family is the landing identity: **warm cream, deep teal-green, bronze accents, arch logo**. Arabic and English; light and dark; RTL and LTR correct by construction. |
| D1-R5 | App-phase updates (recorded for the later app phase, not this dashboard round) | **Two update types.** (1) **Small automatic in-app updates** for content and interface changes, with signing, staged rollout and automatic rollback. (2) **Large updates** through the agreed popup: optional **Update/Later** or **forced**, server-decided. Anything touching app structure, permissions, player or protection is a large update. |

## 2. Three visual directions

The three directions below are the design thinking that existed when the code-based build was
stopped. They are genuinely different in character and stay inside the brand family. Each is shown in
Arabic RTL, light mode, on the overview screen and the students list screen.

| Code | Name | Character | Trade-off |
|---|---|---|---|
| A | **The Ledger** — السِجل | Gives the academy the gravity of an institution whose records are beyond reproach: warm paper, hairline rules, a naskh voice for headings. | Trades visual speed for gravity: high density and hairline type make fast scanning slower than an operations console. |
| B | **The Majlis** — المجلس | Gives the academy a hospitable, premium presence: deep pine, warm sand and soft arches make administration feel personal rather than bureaucratic. | Trades density for space: cards, arches and generous spacing mean fewer records per screen and more scrolling. |
| C | **The Console** — المنصة | Gives the academy the precision of an operations room: an ink rail, hairline grid, monospaced figures and states readable at a glance. | Trades brand warmth for instrument severity: density and technical fields can read more administrative than human. |

The Arabic character statements are preserved verbatim from the direction definitions:

- **A:** يمنح الأكاديمية وقارَ مؤسسةٍ سجلاتها مضبوطة: ورق دافئ، خطوط شعرية، وخط نسخي للعناوين.
- **B:** يمنح الأكاديمية حضورًا كريمًا ودافئًا: عمق الصنوبري، رملٌ كريمي، وأقواسٌ ناعمة تجعل الإدارة تبدو شخصية لا بيروقراطية.
- **C:** يمنح الأكاديمية دقة غرفة عمليات: شريط داكن، شبكة شعرية، أرقام أحادية المسافة، وحالات تُقرأ بنظرة.

### 2.1 Direction notes and light-mode tokens

The values below are the light-mode CSS tokens of the frozen mockups. They are design evidence, not a
merged design system. Dark-mode variants exist in each direction's stylesheet.

**A — The Ledger.** Paper-and-ink ledger; a contents-style sidebar; numbered navigation; thin rules;
naskh headings; tables carry the record. Palette: background `#f2eee2`, paper `#faf7ee`, raised
`#fffdf7`, ink `#1b1a15`, muted `#5f5b4e`, rule `#ddd5c2`, pine `#124f42`, bronze `#8a5e1e`, bronze-2
`#b08234`, success `#1f6b45`, warning `#7a5200`, danger `#992b2b`, tint `#ece5d5`. Type: Source Serif 4
and Noto Naskh Arabic for headings; Inter and IBM Plex Sans Arabic for UI.

**B — The Majlis.** Hospitable card system; deep pine sidebar; warm sand field; soft arches; generous
spacing; summary cards before tables. Palette: background `#f4eee2`, surface `#fffbf2`, raised
`#ffffff`, pine `#0f4a3d`, pine-2 `#123f35`, on-pine `#fff8e9`, ink `#1b1e18`, muted `#62685a`, line
`#e6dcc8`, bronze `#8a5e1e`, bronze-2 `#a9762f`, success `#1d6b4b`, warning `#8a5a06`, danger
`#a02d2d`, tint `#f0e6d2`. Type: IBM Plex Sans Arabic and Inter; headings in the sans voice, not naskh.

**C — The Console.** Operations-room shell; dark ink rail; hairline grid; monospaced figures; status
readable at a glance. Palette: background `#e9edea`, surface `#f7f8f4`, raised `#ffffff`, shell
`#0b1a16`, shell-2 `#0f231d`, on-shell `#eaf2ec`, ink `#0e1714`, muted `#56625c`, line `#ccd6d1`,
teal `#0b5c4b`, teal-2 `#127a63`, bronze `#96651f`, bronze-2 `#b58136`, success `#127a4b`, warning
`#8a5b00`, danger `#a02a2a`, grid `#e1e7e3`, LED `#12a06a`. Type: IBM Plex Sans Arabic and Inter,
with IBM Plex Mono for figures and identifiers.

### 2.2 Shared brand family

- Warm cream field; deep teal-green as the primary structural colour; bronze as the accent.
- Arch logo: a single arch mark used alone or in a lockup with the ruled short Arabic form.
- Arabic-first RTL; English LTR; light and dark are both defined in the direction stylesheets.
- All screens use synthetic demo data. No real student data is present.

## 3. Image artifacts

The six review images are at:

`/root/workspace/Projects/dr-pargal-academy/design/d1/images-2026-12-11/`

| Direction | Overview | Students list |
|---|---|---|
| A — The Ledger | `direction-a-ledger-overview-ar-light.png` | `direction-a-ledger-students-ar-light.png` |
| B — The Majlis | `direction-b-majlis-overview-ar-light.png` | `direction-b-majlis-students-ar-light.png` |
| C — The Console | `direction-c-console-overview-ar-light.png` | `direction-c-console-students-ar-light.png` |

A single overview image is at `directions-contact-sheet.png` (three rows, two columns). The source
captures are under `design/d1/screenshots/{a,b,c}/`; the six review images are copies of the
`overview-ar-light.png` and `students-ar-light.png` captures, 2880 × 1800 px.

The direction mockups are at `design/d1/a/`, `design/d1/b/`, and `design/d1/c/`, with shared data,
fonts and review chrome under `design/d1/assets/`. **They are frozen.** No direction code is to be
written or changed; the build waits for the details discussion and the owner's direction choice.

## 4. What changed in this round

- The running code-based direction session (`dpa-d1-dashboard-20261211`) was interrupted through the
  gateway JSON-RPC control; its admission settled as `terminal / interrupted`. It is not running.
- No new direction pages were built and no direction code was written after the stop. The existing
  mockups and their captured screenshots were kept.
- The six images above were selected from the frozen captures, renamed, and verified visually. A
  contact sheet was composed for review.
- The owner rulings were recorded here.
- No dashboard implementation, no production build, and no final design-system merge was performed.

## 5. Open questions for the details discussion

1. **Direction choice or mix:** choose A, B, C, or a defined mix. No final design system until the
   owner decides.
2. **Mobile confirmation channel:** SMS OTP, authenticator push, or another channel. The ruling says
   "mobile confirmation" but not the mechanism.
3. **Idle session duration:** the ruling says "expires on idle" but not the interval.
4. **Sign-in and student-detail images:** the frozen mockups contain both screens in Arabic and
   English, light and dark. They are not part of this six-image round; they can be captured on
   request.
5. **Design-token reconciliation:** `packages/design-tokens` currently holds the generic foundation
   palette. The D1 direction tokens above are not merged into it; that merge waits for the direction
   decision.

## 6. Verification and unverified items

**Observed**

- The six images exist at the paths above and are 2880 × 1800 PNGs.
- Visual review confirms each is Arabic RTL, light mode, inside the warm-cream / deep-teal / bronze
  family with the arch logo, and shows the overview and students-list screens without visible text
  corruption.
- The previous direction session's admission is `terminal` with outcome `interrupted`.
- The brand literal in the mockup data is `د. برجل اكاديمي`; the sections are the seven approved
  sections; the owner list contains exactly Ahmed and Mohamed.

**Unverified / not done**

- The owner has not chosen a direction, and no final design system is approved.
- The mobile-confirmation mechanism and idle timeout are not specified.
- The images are captures of static mockups, not a running dashboard; they do not prove runtime
  behaviour, accessibility, or performance.
- The screenshots are local working-tree artifacts under `design/` and are not committed to the
  repository.
