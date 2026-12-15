# D1 independent review — Xing4.1-Preview, free-window run (2026-12-15)

**Reviewer model:** `XingChenAGI/Xing4.1-Preview` via SiliconFlow (285B/17B MoE, 1M context,
tool support).
**Date:** 2026-12-15 (Africa/Cairo).
**Route:** `tier1-heavy-review` (`delegation.backend: model_map`).
**Cost window:** the provider's free window, through 2026-12-15. This is the free-window run; from
2026-12-16 the model is at an 80% discount through 2026-12-20, then list price.
**Inputs:** `docs/design/D1-DESIGN-SYSTEM-2026-12-12.md` (specification) and
`docs/design/D1-APPROVAL-2026-12-15.md` (approval and project record). The six rulings in the
approval record override the specification where they differ.
**Method:** independent subagent, no parent conclusions; it read both documents itself and returned
a schema-bound verdict. 7 API calls, 374.4 s, route label `tier1-heavy-review`, no fallback.
**Status:** advisory review; it does not change the owner's approval or the six rulings.

## Verdict

**READY_WITH_CONDITIONS.** The approved design is internally coherent and implementable. The token
architecture, glass rules, 278-pair contrast proof, motion system and accessibility framework are
sound. Three conditions should be resolved before Increment 6 implementation: the component
inventory gap for the new mobile surfaces, the stale `charts mirrored` line in §10.2, and the
missing Arabic labels for the bottom bar.

## Findings

### HIGH — component inventory contradicts the approval's "stands unchanged" statement

Approval §4 says the component inventory stands unchanged, but R-1 requires a fixed bottom
navigation bar with four destinations and a More control, and R-6 requires a fixed labelled primary
action above the bottom bar on four sections. Spec §7 lists 34 components and contains neither
`BottomBar` nor `FixedActionBar`; `PageHeader`'s only mobile state is `mobile icon-action` (§7 line
336), which R-6 replaces.

Required action: add `BottomBar` and `FixedActionBar` (or equivalents) with their states to §7
before Increment 6, and amend approval §4 to say the inventory is amended by R-1 and R-6.

### HIGH — spec §10.2 still says "charts mirrored", contradicting R-2

Spec §10.2 line 505: "RTL: logical properties only; directional icons mirrored; charts mirrored;
numerals isolated." R-2 requires every time-series chart to keep a left-to-right time axis in both
page directions. The approval's change table lists §4.2 but omits §10.2, so an implementer reading
§10.2 would mirror charts and violate R-2.

Required action: amend §10.2 to "charts use a left-to-right time axis in both page directions" or
add §10.2 to the approval's change table before the spec is used as the implementation contract.

### MEDIUM — PageHeader's mobile state conflicts with R-6 on four sections

R-6 makes the primary action a fixed labelled bar on Students, Payments, Courses & lectures and
Subscriptions & plans; the PageHeader mobile state is an icon action. The two patterns contradict
each other on those sections.

Required action: document the split — on R-6 sections PageHeader omits the primary action on mobile
and the fixed bar replaces it; on overview, reports and settings PageHeader keeps its mobile
icon-action.

### MEDIUM — Arabic labels for the bottom bar are not specified

The approval lists the destinations in English only (Overview, Students, Payments, Courses &
lectures) and R-1 describes logical mirroring but no Arabic strings. Spec §11.1 requires every
visible string to come from the typed dictionary.

Required action: define the Arabic labels for the four destinations and the More control in the
i18n dictionary, and confirm RTL icon and active-indicator mirroring.

### LOW — glass cost is a software proxy at the hard ceiling

Spec §5.4: the host has no GPU passthrough; the 1024 viewport with two glass layers measures
33.2 ms p95, at the 33.3 ms hard ceiling; the 390/phone probe is 16.7 ms with one layer. Real-device
validation is deferred to Increment 6 (§13.4).

Required action: keep real-device glass cost as a hard Increment 6 gate; if the owner-supplied
low-end device is unavailable, name it unverified as §13.4 requires. No design change.

### LOW — the 728-composite accessibility script is not re-runnable

Spec §5.5 says the reviewer's 728-composite script is not in the repository; the 278-pair proof is a
subset, not a rerun.

Required action: retain the 728-composite script in the repository or document the gap explicitly;
the 278-pair CI test is necessary but not sufficient for the full matrix.

### LOW — the fixed bars add unmeasured weight to the performance budget

Spec §9.1 budgets ≤ 180 KB JS and ≤ 45 KB CSS; R-6 adds a persistent fixed bar on four of seven
mobile sections, and no measurement in §9 or §5.4 accounts for its markup and interactivity.

Required action: include `BottomBar` and `FixedActionBar` weight in the Increment 6 build-manifest
verification; reduce scope or optimize if the budget is exceeded.

## Unverified (as named by the review)

- Real-device frame time for the glass material on a low-end Android device (§5.4, §9.2, §13.4).
- Real font subset sizes for IBM Plex Sans Arabic and Inter (§13.4).
- Built JS/CSS route weights for the dashboard (§13.4).
- Field INP after launch (§9.2).
- TalkBack/VoiceOver pass, axe/Lighthouse audit, 200% zoom, 320 px width audit (§10.2).
- Whether the 728-composite matrix is retained in the repository (§5.5).
- The gate mechanism, mobile-confirmation provider and audit storage design (§13.4).
- Arabic labels for the bottom-bar destinations and More control.

## Record

Evidence: `/root/workspace/Projects/hermes-subagent-orchestration-2026-11-09/evidence/heavy_review_xing_20261215.json`.
This file is a local review record, not committed; the six rulings and the approval remain the
owner's decisions.
