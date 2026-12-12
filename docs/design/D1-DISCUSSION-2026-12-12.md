# D1 — Design discussion and agreed direction

**Date:** 2026-12-12 (Africa/Cairo).
**Status:** Discussion round complete; **design system proposed for owner approval**.
No dashboard build has started.
**Companion specification:** `docs/design/D1-DESIGN-SYSTEM-2026-12-12.md`.
**Review images:** `design/d1/images-2026-12-12/` (8 PNG, 2×).

---

## 1. What was reviewed

| Input | Evidence |
|---|---|
| Owner's verdict on the first dark round and the second unified round | Owner message, 2026-12-12. The round-1/round-2 images themselves are not in the repository; the verdict is recorded as owner evidence, not re-observed here. |
| Frozen direction record | `docs/design/D1-DIRECTIONS-2026-12-11.md` |
| Frozen directions A/B/C | `design/d1/{a,b,c}/`, screenshots under `design/d1/screenshots/` |
| Landing identity | Live `http://127.0.0.1:8080` in Arabic light/dark; token source `packages/design-tokens/src/index.ts` v3.0.0 hash `bb71be995733ce58` |
| Sign-in artifacts | `design/d1/b/b.js` L263–307 and the light/dark captures under `design/d1/screenshots/b/` |
| Current prototype | `design/d1/system/` and the eight captures |
| Research base | Apple HIG, W3C WCAG 2.2, W3C ALReq, Material 3 motion, NN/g, Android accessibility, web.dev, MDN, a published blur-cost case study |

The owner's core verdict is accepted without re-litigation: **the direction was good, not yet the
best; dark had character, but the modes were not one design; round two fixed parity, clutter and
mobile stacking.** This round turns that verdict into rules that can be tested.

---

## 2. What the artifacts themselves show

These are concrete, file-backed observations; they corroborate the class of defect the owner saw.

1. **The frozen sign-in uses a 30-minute idle message.** `design/d1/b/b.js` L269:
   `"تنتهي الجلسة تلقائيًا بعد ٣٠ دقيقة من عدم النشاط…"`. The owner's ruling is **15 minutes**.
   A visual direction that contradicts the security contract cannot be approved as-is.
2. **The frozen sign-in invents an account and a phone number.** `b.js` L299 (`ahmed@example.com`)
   and L268/L277 (the `+20 100 ••• 7742` literal, rendered at L301). Neither exists in the contract;
   `example.com` is a reserved documentation domain, not the product domain.
3. **The frozen sign-in shows owner names on the authentication surface.** `b.js` L292–293:
   `أحمد ومحمد — مالكان`. The ruling is that the gate is before the sign-in; the sign-in card does
   not need to profile the two owners, and a protected page should reveal less, not more.
4. **The frozen sign-in pre-fills a completed code and a timer.** `b.js` L284 (the pre-filled digits)
   and L303 (the rendered timer; its literal is L268/L277). The screen shows step 2 as already filled
   while the button says "Confirm sign-in"; a static review cannot tell whether this is a state or a
   decoration. The approved composition separates step 1 and step 2 and never pre-fills a credential.
5. **The frozen directions define three incompatible component vocabularies.** A is a ledger with
   hairline rules and naskh headings; B is a card system with arches; C is an operations console
   with a dark rail and monospaced figures. "A mix" would not be one design system.
6. **The frozen record itself says the directions are evidence, not a merged system.**
   `D1-DIRECTIONS-2026-12-11.md` §2.1 and §5.5: the direction tokens are not merged, and the
   design-token package still holds the generic foundation palette.

---

## 3. Critique: what must change, and why

Each finding names the evidence, the alternative considered, and the decision. Sources are primary
where possible.

### Finding 1 — Theme parity is an architectural property, not a visual pass

**Claim.** Light and dark must render the **same DOM, same text, same geometry**; only semantic token
values change. A dark-only card, badge or button is a defect even if it looks good.

**Evidence.** Owner observation of round 1 (dark-only security cards, invented badges). Apple's Dark
Mode guidance says dark colours "aren't necessarily inversions" and that the system uses base and
elevated background colours to preserve hierarchy; it expects the same interface, not a second one
([Apple HIG Dark Mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode)).
The prototype proves the property: 8 cells, DOM/text/geometry identical, maximum delta **0.00 px**
(`receipts/parity-2026-12-12.json`).

**Alternative rejected.** A separate "dark component set" with richer cards. It is the fastest way
to ship two products that drift at every change, and it makes every future component a two-mode
design review.

**Decision.** One component tree; `html[data-theme]` selects tokens; no component may branch on
theme. CI asserts parity at 390/768/1024/1440.

### Finding 2 — Glass is a functional layer, not a content skin

**Claim.** Frosted glass belongs on the five named functional surfaces; it must not cover tables,
forms, dense lists or content cards. On a phone, one glass surface is composited; on desktop, two.

**Evidence.** Apple's Liquid Glass guidance is explicit: "Don't use Liquid Glass in the content
layer"; "Use Liquid Glass effects sparingly"; and for components with a significant amount of text
such as sidebars, use the regular variant
([Apple HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials)).
Backdrop blur is a per-frame convolution over the area behind the element; the cost scales with area
and radius, and mobile tile-based GPUs are the worst case
([blur case study](https://knecht.works/updates/mobile-performance); [MDN `backdrop-filter`](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter)).
Our own probe: at 1024 with software raster and 4× CPU, two large glass layers raise p95 frame time
from **16.7 ms to 33.2 ms** and dropped frames from **0% to 5.2%**; at 390 with only the top bar,
the cost is **not measurable** (16.7 ms both).

**Alternative rejected.** "Glass everywhere" as the premium signal. It fails Arabic text contrast on
busy backgrounds, spends the GPU budget on content, and makes the dashboard harder to read, which is
the opposite of the owner's priority.

**Decision.** The five-surface rule, **max 2 visible blurred surfaces in any state** (current 2
desktop / 1 mobile), 20 px blur, opaque fallbacks for no support/reduced transparency/high contrast,
and no glass on content. The cap is 2, not 3: two large layers at 1024 measured 33.2 ms p95 against
16.7 ms opaque, and the reviewer's raster probe grew superlinearly (5.2 → 12.7 → 35.3 ms at 0/4/8
surfaces). A modal therefore replaces the shell blur instead of adding a third layer.

### Finding 3 — The identity already exists; extend it, don't replace it

**Claim.** The dashboard must be recognisably the same family as the landing page: warm cream
`#F7F4ED`, deep teal `#12594A`, bronze `#8A5E1E`, arch mark, rounded cards, small labels; dark
`#0C1211` with mint `#63C9A8`. The v3.0.0 token set is the source, not a mood board.

**Evidence.** Live landing captured at 1440 and 390 in both themes; the token file defines the
family and its glass layer; the landing's `.threshold-mark` is the arch. The frozen direction record
itself says the visual family is the landing identity (D1-R4).

**Alternative rejected.** A new dashboard palette "because it is a different product". It would
sever the brand at the exact surface where the two owners spend their day, and would require a
second contrast proof.

**Decision.** Additive tokens only: 12 new colour roles, all derived from the same family; no new
typeface; no new logo. A serif/naskh display face was also rejected: the landing uses Plex + Inter,
and a second display face is a second identity.

### Finding 4 — Content provenance is part of the design

**Claim.** Every string must come from the dictionary; no invented domain, badge, phone number, owner
name or security card. Demo data is labelled in the review record, never disguised as real.

**Evidence.** `example.com` and the masked `+20` number in `b.js`; the owner's round-1 report of
invented domains and badges. The reserved `example.com` domain is a documentation literal, not a
product address.

**Alternative rejected.** "It is only a mockup" as a defence. Mockups become the reference
implementation; a fake domain in a review image is how a fake domain reaches production.

**Decision.** The only dashboard domain on a surface is `dashboard.ahmedsaleh.pro`. The review data
is synthetic and stated as such; no student data.

### Finding 5 — Density should serve two owners, not a demo

**Claim.** The overview answers four questions in five seconds: how many active students, how much
revenue this month, what needs attention now, and what is happening today. Four KPI cards, one
revenue chart, one Today panel, one recent-payments table. No insight cards, no "AI" badges, no
duplicate security cards.

**Evidence.** The owner's clutter complaint; the two-owner scope (D1-R1); the seven-section IA
(D1-R3). The comparative review (section 6) found that dense admin systems earn density through a
small number of repeated primitives, not more card types.

**Alternative rejected.** A bento dashboard with six to eight cards. It looks richer in a screenshot
and is slower to scan; every extra card is another thing to maintain in two themes and two
directions.

**Decision.** The four-block overview; every additional block must replace one, not add to it.

### Finding 6 — Arabic typography and numerals are not a translation layer

**Claim.** Arabic sets 6% larger with 12% more leading and zero tracking; numerals are locale-native
(Arabic-Indic in `ar-EG`, Latin in `en`); numbers are isolated for bidi; table figures are tabular or
right-aligned.

**Evidence.** W3C ALReq lists Egypt in the Arabic-Indic numeral region and states numbers are written
left-to-right even in RTL text; it also describes the limits of intra-word spacing in Arabic
([W3C ALReq](https://www.w3.org/TR/alreq/)). The frozen token suite already encodes 1.06/1.12/0.
The observed mock mixed `٠٠:٤٢` and `00:42`, which is exactly the failure this rule prevents.

**Alternative rejected.** Latin digits everywhere for "alignment". It contradicts the locale and the
existing Arabic UI; a mixed system is worse than either choice.

**Decision.** Explicit `Intl` numbering; Arabic-Indic for `ar-EG`; currency `ج.م`; dates `ar-EG`;
`font-variant-numeric: tabular-nums` where the face supports it; right-aligned numeric columns.

### Finding 7 — Seven sections do not fit a bottom bar

**Claim.** Desktop uses a persistent sidebar; below 1024 the same sidebar becomes a closed drawer.
No bottom navigation.

**Evidence.** Seven destinations, two owners. Mobile bottom bars are conventionally 3–5
destinations; a "More" sheet would duplicate the IA and add a second navigation component. The
owner's "same components everywhere" rule favours one sidebar component with a responsive mode.
Material's navigation guidance and NN/g's mobile-table guidance both favour preserving the
information architecture over inventing a second one.

**Alternative rejected.** Bottom bar (Overview, Students, Payments, More). It hides three sections,
adds a "More" surface, and needs its own state, labels and tests.

**Decision (provisional — mobile navigation is an open owner decision, §8.6).** Sidebar + drawer is
the current specification: 48 px items, active state primary-soft + 3 px bronze bar, theme and
language controls inside the drawer on mobile. No bottom navigation is built until the owner rules;
the panel's hybrid alternative and its trade-offs are recorded in §8.6.

### Finding 8 — Tables become cards, not horizontal scroll

**Claim.** Below 768 px every primary data table becomes a record card that preserves identity,
amount, status and date; plan and method become a meta line. No horizontal scrolling for primary
records.

**Evidence.** NN/g's mobile-table research treats horizontal scrolling and sticky columns as
last-resort tools for large comparison tables, not for a four-record operational list
([NN/g Mobile Tables](https://www.nngroup.com/articles/mobile-tables/)). At 390 px, five columns
cannot be legible without zoom; the owner's rule is explicit. The prototype's payment cards fit
four records without clipping; the render audit reports zero horizontal overflow.

**Alternative rejected.** A sticky-first-column table with horizontal scroll. It preserves the table
metaphor but hides the amount/status relationship on the device where the owners check payments.

**Decision.** The mapping in the specification §6.3; one record component, same status pill, no
duplicated data source.

### Finding 9 — Motion must earn its milliseconds

**Claim.** Motion exists for feedback, orientation and state change only; 90–280 ms; no animation
that delays an interaction; reduced motion removes transforms.

**Evidence.** Material 3's short durations (50–200 ms) are for small utility transitions, medium
(250–400 ms) for medium areas; its standard easing is `cubic-bezier(0.2, 0, 0, 1)`
([Material 3 motion tokens](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs)).
WCAG 2.3.3 requires interaction-triggered motion to be disableable
([W3C 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html)). A
dashboard is a tool, not a title sequence: we choose the short end of each band.

**Alternative rejected.** Scroll reveals, count-up numbers, chart draw-in and card hover lift. They
are decorative, they add long tasks, and they make the page feel slower than it is.

**Decision.** The motion table in the specification §8; reduced-motion pass; no decorative motion.

### Finding 10 — Contrast must be measured on the composite

**Claim.** Every text/UI pair passes WCAG AA in both modes; glass is measured after compositing the
panel over the ambient stop over the page, not as a token pair.

**Evidence.** 278 pairs measured, 0 failures (139 per mode): worst text overall 4.57:1 (bronze on the
modal-over-scrim composite), worst UI overall 3.73:1 (control boundary on the same composite), worst
glass text 5.33:1 light / 6.01:1 dark, worst glass UI 4.35:1 / 4.53:1, worst wash-on-glass 4.89:1
(bronze on an 80% tint wash over glass). Method: WCAG relative luminance, matching the landing's
`glass.test.mjs`, extended to the modal-over-scrim and the video-scrim composites. WCAG thresholds:
4.5:1 text, 3:1 large text and non-text
([1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html),
[1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)).

**Alternative rejected.** "It looks fine" or a single foreground/background pair. A translucent
surface has no single background; the worst ambient stop is the only honest measurement.

**Decision.** The 278-pair test becomes a CI gate when the token extension is merged. The accessibility
review's objections are closed by the token fixes and the narrowed material rules in §6.1 below.

---

## 4. Alternatives considered, and why rejected

| Alternative | Why it was attractive | Why rejected |
|---|---|---|
| Separate dark component set | More visual freedom; dark can be moodier | Two products that drift; owner's round-1 defect; every component twice |
| Glass on all cards | Immediate "premium" signal | Arabic contrast on busy content; GPU cost; owner's explicit prohibition |
| Serif/naskh headings in the dashboard | Gravity, editorial character | Landing identity is Plex/Inter; second display face is a second brand |
| Latin digits everywhere | Easier column alignment | Contradicts `ar-EG` numeral region and the existing UI; mixed digits already caused a defect |
| Bottom navigation on mobile | Familiar app pattern | Seven destinations > 5; duplicates the IA; violates "same components". The 4-destination + More hybrid remains open with the owner — §8.6 |
| Sticky-column horizontal-scroll tables | Preserves table comparison | Hides amount/status on 390; owner ruled cards |
| Bento overview with 6–8 cards | Looks richer in a screenshot | More to scan, more to maintain, more clutter; four questions are enough |
| Count-up KPI numbers / chart draw-in | Feels alive | Decorative; delays reading; long tasks; reduced-motion work |
| Floating action button | Mobile-friendly primary action | Duplicates the page header action; floats over content; one more pattern |
| Owner names/badges on sign-in | Reassures "this is the right place" | Reveals more on an auth surface; not needed after the gate |
| 30-minute idle "keep session" | Fewer re-logins | Contradicts the 15-minute ruling; an unrequested security mechanism |

---

## 5. Research base

| Source | What it settles | Use |
|---|---|---|
| [Apple HIG — Materials](https://developer.apple.com/design/human-interface-guidelines/materials) | Glass is a functional layer; "Don't use Liquid Glass in the content layer"; use it sparingly; regular variant for text-heavy sidebars | Five-surface rule |
| [Apple HIG — Dark Mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) | Dark is not an inversion; base/elevated surfaces; contrast ≥4.5:1, aim 7:1 for custom small text | Same components, token-only change |
| [W3C WCAG 2.2 — 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) | 4.5:1 text, 3:1 large text | Contrast pairs |
| [W3C WCAG 2.2 — 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) | 3:1 for control boundaries, states and meaningful graphics | Border/focus/chart proof |
| [W3C WCAG 2.2 — 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | 24×24 CSS px minimum, spacing exception | We adopt 48 px, above the floor |
| [W3C WCAG 2.2 — 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html) | 2 px perimeter, 3:1 focus indicator | 2 px ring + 2 px offset |
| [W3C WCAG 2.1 — 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html) | Interaction motion can be disabled; `prefers-reduced-motion` is a sufficient technique | Reduced-motion pass |
| [W3C ALReq](https://www.w3.org/TR/alreq/) | Egypt uses Arabic-Indic numerals; numbers run LTR inside RTL; intra-word spacing is constrained | Numeral and Arabic type rules |
| [Material 3 — easing and duration](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs) | Short 50–200 ms, medium 250–400 ms; standard easing `cubic-bezier(0.2,0,0,1)` | Motion tokens |
| [NN/g — Mobile Tables](https://www.nngroup.com/articles/mobile-tables/) | Horizontal scroll/sticky columns are last resort; legibility drives the choice | Table-to-card |
| [Android accessibility — touch targets](https://support.google.com/accessibility/android/answer/7101858) | 48 dp target, ~9 mm, 8 dp spacing | 48 px targets |
| [web.dev — Web Vitals](https://web.dev/articles/vitals) | LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 at p75 | Performance budget |
| [CSS blur case study](https://knecht.works/updates/mobile-performance) | Backdrop blur recomputes per frame; cost scales with area/radius; mobile tile GPUs suffer; don't animate radius | Glass budget and probe |
| [MDN — backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter) | Backdrop roots and filter semantics | Fallback and nesting rules |

---

## 6. Design partner panel — results

The panel was dispatched as three independent reviews. Two completed, one route failed, and one
substitute review was run on a working route and is labelled as a substitute throughout. The failed
route is an open gap in the panel, not a silent agreement.

| # | Review | Route / model | Status | Verdict |
|---|---|---|---|---|
| 1 | Accessibility and performance | `river` / `deepseek-ai/DeepSeek-V4.1-Flash-1017` | Completed 2026-12-12 08:38:22 EET, 338.6 s | **BLOCK the glass material as written; the direction itself is provable.** 31 failures in 728 composites, five named causes; all five are closed by the token additions and narrowed rules in §5.5 of the specification. |
| 2 | Comparative design systems | `river` / `zai-org/GLM-5.3-Flash` | Completed 2026-12-12 08:38:22 EET, 93.8 s | Adopt the persistent sidebar on desktop and a **4-destination bottom bar + More** on mobile; adopt the Polaris record transform; reject drawer-only as the sole mobile model and reject a 7-item bottom bar. Its mobile-navigation dissent is §8.6. |
| 3 | Design director | `tokenharbor` / `mimo-v2.6-pro` | **FAILED** 2026-12-12 08:32:45 EET, 2.03 s | **HTTP 402 — no report.** The provider returned: `No active plan was found on this account (API key thk_live_...CsDf) and the wallet balance can't cover this model; if you hold a Pass, make sure your app uses a key from the account that holds it (https://tokenharbor.ai/dashboard/api-keys) or contact support (request id chatcmpl-2a8164676d624cecbf04)`. A route health probe at 09:19:37 EET failed again in 1.08 s with the same HTTP 402 and request id `chatcmpl-61a4d2183e754fa9982e`. The route was not retried again. |
| 4 | **Substitute** design director | `river` / `nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-NVFP4` (vision) | Completed 2026-12-12 09:41 EET; six images inspected | **Coherent, not approval-ready for Increment 6.** The direction is internally consistent; the blocker is the undecided mobile navigation, and the sign-in composition changes between desktop and phone without being stated. This is a **substitute for review 3**, not the original: it does not count as the third panel member, and the original report remains missing. |

### 6.1 What the panel agreed

- **The direction is coherent.** All three executed reviews accepted the one-component-tree rule, the
  landing identity (warm cream, deep teal, bronze, arch; near-black green with mint in dark), the
  token-only theme change, the five-surface glass restriction, the Arabic type scale and numerals,
  and tables becoming record cards below 768 px.
- **No review found a palette or component-tree defect in the unified prototype.** The accessibility
  review's objections were to the material and token maths, not to the visual direction; its five
  causes are closed in the specification §5.5.
- **Density is right for two owners.** The comparative review's four-level ladder (KPI, chart, card,
  row) matches the specification's four-block overview; no review asked for more cards or a bento.
- **The substitute found no new contrast or typography defect** beyond the items already recorded in
  §5.5 and §10.

### 6.2 What the panel did not agree, and its disposition

| Item | Position | Disposition |
|---|---|---|
| Glass material as written | Accessibility review: BLOCK; 31/728 composites fail | **Closed** by `focus-on-primary`, `video-scrim`, the no-text-on-`track` rule, the no-control-on-primary rule, and the 278-pair re-measure (§5.5). |
| Mobile navigation | Comparative review: drawer-only fails discoverability; recommends 4 + More. Substitute: the open decision itself blocks Increment 6; suggests shipping drawer-only as the default. Specification: drawer-only is provisional and no mobile navigation is built before the owner rules. | **Open — owner decision (§8.6).** The substitute's "ship a default" suggestion is rejected: it would override an explicit owner gate (D1-R1/A-01) and §13.2 of the specification. The comparative review's hybrid remains the recorded alternative. |
| Sign-in composition | Substitute: desktop split and phone single card are two compositions and the phone variant is not stated in the specification. | **Applied:** §12.2 now states the phone composition explicitly (compact header, same card). The desktop split-versus-centred choice remains owner decision §13.3.3. |
| Chart time direction | Substitute recommends an LTR time axis inside the RTL page, citing ALReq's LTR-run rule. | **Recorded, not applied:** both variants remain defensible and the choice is owner decision §13.3.1. The recommendation is evidence for that decision, not a specification change. |
| Overview density | Substitute notes the four KPI cards stack 2×2 at 390 px. | **Recorded as a trade-off:** density is owner decision §13.3.2; the 2×2 stack is the measured mobile composition, not a defect. |

### 6.3 Substitute review findings, one by one

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F-01 | blocker | Mobile navigation is undecided and Increment 6 is barred from implementing it. | **Valid as a statement of the gate; already recorded.** This is the owner decision in §8.6, not a new specification defect. |
| F-02 | high | Desktop uses a split brand panel + card; phone collapses to a single card and a header, and the specification does not state the phone composition. | **Applied** in §12.2: the phone composition is now explicit; the card component and its contents are unchanged. |
| F-03 | high | Chart time-axis direction is unresolved. | **Already an owner decision** (§13.3.1); recorded with the substitute's ALReq argument, not decided here. |
| F-04 | medium | Four KPI cards stack 2×2 at 390 px and density is not owner-confirmed. | **Already an owner decision** (§13.3.2); the 2×2 stack is the measured composition. |
| F-05 | medium | Two desktop glass surfaces sit at the 33.2 ms p95 ceiling; a modal must suppress the sidebar blur; no modal state is captured. | **Already closed by rule** (§5.3: a modal replaces the shell blur; max 2 in any state) and **recorded as unverified** (§13.4: no modal-open capture). |
| F-06 | medium | Arabic-Indic numerals are visible but static images cannot prove they come from `Intl`. | **Valid as an unverified item**, not a defect: §4.2 mandates `Intl`; the runtime assertion belongs to Increment 6. Added to §13.4. |
| F-07 | low | 48 px targets and the zero-below-44 claim cannot be derived from static PNGs. | **Rejected:** the audit did not measure the PNGs. `audit-2026-12-12.json` measured DOM boxes in `render.mjs`; every row has `small_targets: []` and `all_targets_ok: true`. The images are the record, the audit is the measurement. |

### 6.4 Panel verdict

The direction and the design system are **ready for the owner's approval apart from the six open
decisions** in §8 and §13.3, with mobile navigation first among them. The panel is **two completed
specialist reviews plus one substitute**, not three completed reviews; the design-director report is
missing because its route failed at the provider, and that gap is recorded rather than papered over.

---

## 7. What was agreed

1. **One design, two modes.** Same DOM, text and geometry; tokens only; parity is a test, not a
   promise.
2. **The landing family is the identity.** Warm cream, deep teal, bronze, arch, rounded cards,
   small labels; dark near-black green with mint.
3. **Glass is restricted.** Top bar, sidebar, modals, sign-in card, video controls; never tables,
   forms, dense lists or content cards.
4. **Arabic first.** Plex Arabic + Inter, 1.06/1.12/0, Arabic-Indic numerals in `ar-EG`, bidi
   isolation, no letterspacing on Arabic.
5. **Four questions on the overview.** Active students, monthly revenue, renewals/attention, today.
   Four KPIs, one chart, one Today panel, one payments table.
6. **Seven sections, one sidebar (provisional — mobile navigation is open, §8.6).** Drawer below
   1024; 48 px items. No bottom bar is specified, but no bottom bar is built until the owner rules.
7. **Tables become cards below 768.** Identity, amount, status, date; plan and method as meta.
8. **Motion is functional.** 90–280 ms, purposeful, no decorative delays, reduced motion honoured.
9. **Performance is a gate.** 278 contrast pairs, parity, targets, overflow, glass audit, Lighthouse
   mobile, real-device pass in Increment 6.
10. **Content provenance.** No invented domain, badge, phone number or owner name; every string in
    the dictionary; every sensitive action audited by name.

---

## 8. Open decisions for the owner's eye

1. **Chart time direction.** Current proposal mirrors the x-axis for RTL: time reads right → left.
   The alternative is a left-to-right time axis inside the RTL page. Both are defensible; the owner
   should choose with the image in front of him.
2. **Overview density.** Current: four KPI cards + chart + Today + table. Alternative: three KPI
   cards and a larger chart. The former answers more operational questions; the latter breathes.
3. **Sign-in composition.** Current: split brand panel + glass card. Alternative: one centred card
   on desktop with the brand as a compact header. The split is more identity-forward; the centred
   card is quieter.
4. **Bronze level.** Current: arch + section rules + active-nav bar + comparison series. Alternative:
   arch only. Bronze is the signature; too much becomes decorative.
5. **Mobile primary action.** Current: icon-only `+` in the page header. Alternative: a full-width
   labelled "Add student" button below the header. The icon keeps the header compact; the label is
   more explicit for a less frequent action.
6. **Mobile navigation — open, owner decision required (§8.6).** The panel did not converge.

### 8.6 Mobile navigation — open decision, both options

The comparative review rejected the specification's drawer-only model as the sole mobile navigation,
and separately rejected a seven-item bottom bar. No owner decision exists; this section records both
viable options without choosing one.

| | Option A — drawer only (current specification) | Option B — hybrid: 4-destination bottom bar + More |
|---|---|---|
| What the owner sees at 390 px | One top bar; navigation behind a hamburger | Overview, Students, Payments and Today always visible; the other three sections behind a More sheet backed by the same drawer |
| Components | One sidebar component with a responsive mode | A second navigation component (bar + More sheet) plus the sidebar on desktop |
| Daily tasks (Students, Payments) | One tap to open the drawer, one to navigate | One tap |
| Discoverability | The comparative review cites NN/g: hidden navigation roughly halves discoverability and raises task time | Every daily destination is labelled on screen |
| IA risk | One place for all seven sections | Two navigation surfaces that must not drift; a "More" grouping decision |
| RTL / Arabic cost | One mirroring rule | 4 labels + icons in 390 px, safe-area insets, RTL mirroring, active state, its own tests |
| Parity cost | One theme-aware component | Two theme-aware components, both modes, both directions |
| Evidence status | Measured in the eight review images (2 blurred surfaces desktop, 1 mobile) | Not rendered or measured in this round |

Trade-off in one line: A is one component and one information architecture but hides the two daily
destinations; B is faster for the daily work but adds a second navigation surface that must be built,
tested and kept in parity.

**Not decided here.** The specification below still describes Option A because that is the current
prototype; it is not an owner ruling, and Increment 6 must not implement mobile navigation until the
owner chooses A or B.

---

## 9. Unverified and not done

- The round-1/round-2 images the owner reviewed are not in the repository; the verdict is owner
  evidence, not re-observed here.
- The **original design-director report is missing**: its route (`tokenharbor` / `mimo-v2.6-pro`)
  returned HTTP 402 before producing a report. The substitute review in §6 is not the original and
  does not count as the third panel member.
- The eight images are static captures; they do not prove runtime behaviour, keyboard, screen
  reader, gate, session expiry, step-up or audit.
- The low-end physical Android measurement is not done; the glass probe is a software-raster proxy
  at 4× CPU, not a phone.
- Font subsets and built JS/CSS weights are estimates, not measurements.
- The gate mechanism and mobile-confirmation provider are not designed here.
- No dashboard code, token merge or deploy has happened.

---

## Appendix — counts reconciled

| Item | Count | Where |
|---|---:|---|
| Review images | 8 | `design/d1/images-2026-12-12/` |
| Screens × themes × widths | 2 × 2 × 2 | sign-in, overview; light, dark; 1440, 390 |
| Contrast pairs | 278 | 139 light + 139 dark; 0 failures |
| Tokens in `:root` | 115 | 31 colour + 8 material + 76 other |
| Colour roles | 31 | 17 frozen base + 14 dashboard (12 visual + `focus-on-primary` + `video-scrim`) |
| Dark overrides | 40 | 31 colour + 4 glass + 2 ambient + 3 elevation |
| Theme-invariant variables | 75 | 115 − 40 |
| Components inventoried | 34 | specification §7 |
| Glass surfaces allowed | 5 | top bar, sidebar, modal, sign-in card, video controls |
| Visible blurred surfaces in review | 2 desktop / 1 mobile | render audit |
| Geometry delta light vs dark | 0.00 px | parity receipt |
| Review image cells with overflow | 0 | audit receipt |
| Visible targets below 44 px | 0 | audit receipt |
| Median glass probe runs | 3 per condition | 4 conditions |
| Panel reviews completed | 2 | accessibility, comparative |
| Substitute reviews completed | 1 | design director (labelled substitute) |
| Review routes failed | 1 | design director (HTTP 402) |
