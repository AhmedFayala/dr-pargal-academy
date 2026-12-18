# Contrast proof — computed from `apps/admin/src/styles/tokens.css`

**Pairs:** 332 non-decorative (light 166, dark 166), **0 failures**. 6 decorative divider pairs measured separately.

Method: WCAG 2.1 relative luminance on composited colours. Glass is the panel alpha over the
worst of the page and the two ambient stops; the modal is `glass-panel-strong` over the
`overlay` scrim; the video glyph is white over the mandatory scrim on a white and a black frame.

## light

Text 143 · UI 23 · decorative 3 · failures 0

- Worst text pair: **c-accent on modal/overlay/bg** — 4.6:1 (min 4.5)
- Worst UI pair: **c-border-control on bg** — 4.22:1 (min 3)
- Worst divider (exempt): c-border on bg — 1.31:1
- Glass alpha sweep 0.68–0.84: worst text 5.29:1 at α=0.68 (`c-accent`); D1 §5.3 claim: ≥ 5.29:1

| # | Kind | Foreground | Background | Ratio | Min | Result |
|---:|---|---|---|---:|---:|---|
| 1 | text | `c-text` | bg | 15.98 | 4.5 | PASS |
| 2 | text | `c-text` | surface | 17.25 | 4.5 | PASS |
| 3 | text | `c-text` | surface-raised | 17.55 | 4.5 | PASS |
| 4 | text | `c-text` | tint | 14.79 | 4.5 | PASS |
| 5 | text | `c-text` | glass-panel/page | 16.89 | 4.5 | PASS |
| 6 | text | `c-text` | glass-panel/ambient-1 | 16.55 | 4.5 | PASS |
| 7 | text | `c-text` | glass-panel/ambient-2 | 16.48 | 4.5 | PASS |
| 8 | text | `c-text` | glass-panel-strong/page | 17.26 | 4.5 | PASS |
| 9 | text | `c-text` | glass-panel-strong/ambient-1 | 17.04 | 4.5 | PASS |
| 10 | text | `c-text` | glass-panel-strong/ambient-2 | 16.99 | 4.5 | PASS |
| 11 | text | `c-text` | modal/overlay/bg | 14.24 | 4.5 | PASS |
| 12 | text | `c-text` | primary-soft | 14.69 | 4.5 | PASS |
| 13 | text | `c-text` | success-soft | 15.29 | 4.5 | PASS |
| 14 | text | `c-text` | warning-soft | 15.33 | 4.5 | PASS |
| 15 | text | `c-text` | danger-soft | 14.89 | 4.5 | PASS |
| 16 | text | `c-text-muted` | bg | 5.81 | 4.5 | PASS |
| 17 | text | `c-text-muted` | surface | 6.27 | 4.5 | PASS |
| 18 | text | `c-text-muted` | surface-raised | 6.38 | 4.5 | PASS |
| 19 | text | `c-text-muted` | tint | 5.37 | 4.5 | PASS |
| 20 | text | `c-text-muted` | glass-panel/page | 6.14 | 4.5 | PASS |
| 21 | text | `c-text-muted` | glass-panel/ambient-1 | 6.02 | 4.5 | PASS |
| 22 | text | `c-text-muted` | glass-panel/ambient-2 | 5.99 | 4.5 | PASS |
| 23 | text | `c-text-muted` | glass-panel-strong/page | 6.27 | 4.5 | PASS |
| 24 | text | `c-text-muted` | glass-panel-strong/ambient-1 | 6.19 | 4.5 | PASS |
| 25 | text | `c-text-muted` | glass-panel-strong/ambient-2 | 6.17 | 4.5 | PASS |
| 26 | text | `c-text-muted` | modal/overlay/bg | 5.18 | 4.5 | PASS |
| 27 | text | `c-text-muted` | primary-soft | 5.34 | 4.5 | PASS |
| 28 | text | `c-text-muted` | success-soft | 5.56 | 4.5 | PASS |
| 29 | text | `c-text-muted` | warning-soft | 5.57 | 4.5 | PASS |
| 30 | text | `c-text-muted` | danger-soft | 5.41 | 4.5 | PASS |
| 31 | text | `c-primary` | bg | 7.49 | 4.5 | PASS |
| 32 | text | `c-primary` | surface | 8.08 | 4.5 | PASS |
| 33 | text | `c-primary` | surface-raised | 8.22 | 4.5 | PASS |
| 34 | text | `c-primary` | tint | 6.93 | 4.5 | PASS |
| 35 | text | `c-primary` | glass-panel/page | 7.91 | 4.5 | PASS |
| 36 | text | `c-primary` | glass-panel/ambient-1 | 7.76 | 4.5 | PASS |
| 37 | text | `c-primary` | glass-panel/ambient-2 | 7.72 | 4.5 | PASS |
| 38 | text | `c-primary` | glass-panel-strong/page | 8.09 | 4.5 | PASS |
| 39 | text | `c-primary` | glass-panel-strong/ambient-1 | 7.98 | 4.5 | PASS |
| 40 | text | `c-primary` | glass-panel-strong/ambient-2 | 7.96 | 4.5 | PASS |
| 41 | text | `c-primary` | modal/overlay/bg | 6.67 | 4.5 | PASS |
| 42 | text | `c-primary` | primary-soft | 6.88 | 4.5 | PASS |
| 43 | text | `c-primary` | success-soft | 7.17 | 4.5 | PASS |
| 44 | text | `c-primary` | warning-soft | 7.18 | 4.5 | PASS |
| 45 | text | `c-primary` | danger-soft | 6.98 | 4.5 | PASS |
| 46 | text | `c-accent` | bg | 5.17 | 4.5 | PASS |
| 47 | text | `c-accent` | surface | 5.58 | 4.5 | PASS |
| 48 | text | `c-accent` | surface-raised | 5.67 | 4.5 | PASS |
| 49 | text | `c-accent` | tint | 4.78 | 4.5 | PASS |
| 50 | text | `c-accent` | glass-panel/page | 5.46 | 4.5 | PASS |
| 51 | text | `c-accent` | glass-panel/ambient-1 | 5.35 | 4.5 | PASS |
| 52 | text | `c-accent` | glass-panel/ambient-2 | 5.33 | 4.5 | PASS |
| 53 | text | `c-accent` | glass-panel-strong/page | 5.58 | 4.5 | PASS |
| 54 | text | `c-accent` | glass-panel-strong/ambient-1 | 5.51 | 4.5 | PASS |
| 55 | text | `c-accent` | glass-panel-strong/ambient-2 | 5.49 | 4.5 | PASS |
| 56 | text | `c-accent` | modal/overlay/bg | 4.6 | 4.5 | PASS |
| 57 | text | `c-accent` | primary-soft | 4.75 | 4.5 | PASS |
| 58 | text | `c-accent` | success-soft | 4.94 | 4.5 | PASS |
| 59 | text | `c-accent` | warning-soft | 4.96 | 4.5 | PASS |
| 60 | text | `c-accent` | danger-soft | 4.81 | 4.5 | PASS |
| 61 | text | `c-success` | bg | 5.91 | 4.5 | PASS |
| 62 | text | `c-success` | surface | 6.38 | 4.5 | PASS |
| 63 | text | `c-success` | surface-raised | 6.49 | 4.5 | PASS |
| 64 | text | `c-success` | success-soft | 5.66 | 4.5 | PASS |
| 65 | text | `c-success` | glass-panel/page | 6.25 | 4.5 | PASS |
| 66 | text | `c-success` | glass-panel/ambient-1 | 6.12 | 4.5 | PASS |
| 67 | text | `c-success` | glass-panel/ambient-2 | 6.09 | 4.5 | PASS |
| 68 | text | `c-success` | glass-panel-strong/page | 6.38 | 4.5 | PASS |
| 69 | text | `c-success` | glass-panel-strong/ambient-1 | 6.3 | 4.5 | PASS |
| 70 | text | `c-success` | glass-panel-strong/ambient-2 | 6.28 | 4.5 | PASS |
| 71 | text | `c-success` | modal/overlay/bg | 5.27 | 4.5 | PASS |
| 72 | text | `c-warning` | bg | 6.3 | 4.5 | PASS |
| 73 | text | `c-warning` | surface | 6.8 | 4.5 | PASS |
| 74 | text | `c-warning` | surface-raised | 6.92 | 4.5 | PASS |
| 75 | text | `c-warning` | warning-soft | 6.05 | 4.5 | PASS |
| 76 | text | `c-warning` | glass-panel/page | 6.66 | 4.5 | PASS |
| 77 | text | `c-warning` | glass-panel/ambient-1 | 6.53 | 4.5 | PASS |
| 78 | text | `c-warning` | glass-panel/ambient-2 | 6.5 | 4.5 | PASS |
| 79 | text | `c-warning` | glass-panel-strong/page | 6.81 | 4.5 | PASS |
| 80 | text | `c-warning` | glass-panel-strong/ambient-1 | 6.72 | 4.5 | PASS |
| 81 | text | `c-warning` | glass-panel-strong/ambient-2 | 6.7 | 4.5 | PASS |
| 82 | text | `c-warning` | modal/overlay/bg | 5.62 | 4.5 | PASS |
| 83 | text | `c-danger` | bg | 6.99 | 4.5 | PASS |
| 84 | text | `c-danger` | surface | 7.55 | 4.5 | PASS |
| 85 | text | `c-danger` | surface-raised | 7.68 | 4.5 | PASS |
| 86 | text | `c-danger` | danger-soft | 6.51 | 4.5 | PASS |
| 87 | text | `c-danger` | glass-panel/page | 7.39 | 4.5 | PASS |
| 88 | text | `c-danger` | glass-panel/ambient-1 | 7.24 | 4.5 | PASS |
| 89 | text | `c-danger` | glass-panel/ambient-2 | 7.21 | 4.5 | PASS |
| 90 | text | `c-danger` | glass-panel-strong/page | 7.55 | 4.5 | PASS |
| 91 | text | `c-danger` | glass-panel-strong/ambient-1 | 7.46 | 4.5 | PASS |
| 92 | text | `c-danger` | glass-panel-strong/ambient-2 | 7.43 | 4.5 | PASS |
| 93 | text | `c-danger` | modal/overlay/bg | 6.23 | 4.5 | PASS |
| 94 | text | `c-text-muted` | muted-soft | 5.37 | 4.5 | PASS |
| 95 | text | `c-primary-text` | primary | 8.22 | 4.5 | PASS |
| 96 | text | `c-primary-text` | primary-hover | 10.17 | 4.5 | PASS |
| 97 | text | `c-primary-text` | primary-pressed | 12.64 | 4.5 | PASS |
| 98 | text | `c-on-brand` | brand-panel | 9.61 | 4.5 | PASS |
| 99 | text | `c-on-brand-muted` | brand-panel | 6.86 | 4.5 | PASS |
| 100 | text | `#FFFFFF (glyph)` | video-scrim over white frame | 5.74 | 4.5 | PASS |
| 101 | text | `#FFFFFF (glyph)` | video-scrim over black frame | 21 | 4.5 | PASS |
| 102 | text | `c-text` | 55% tint over surface-raised | 16 | 4.5 | PASS |
| 103 | text | `c-text-muted` | 55% tint over surface-raised | 5.81 | 4.5 | PASS |
| 104 | text | `c-primary` | 55% tint over surface-raised | 7.5 | 4.5 | PASS |
| 105 | text | `c-accent` | 55% tint over surface-raised | 5.17 | 4.5 | PASS |
| 106 | text | `c-success` | 55% tint over surface-raised | 5.92 | 4.5 | PASS |
| 107 | text | `c-warning` | 55% tint over surface-raised | 6.31 | 4.5 | PASS |
| 108 | text | `c-danger` | 55% tint over surface-raised | 7 | 4.5 | PASS |
| 109 | text | `c-text` | 55% tint over glass-panel/page | 15.71 | 4.5 | PASS |
| 110 | text | `c-text-muted` | 55% tint over glass-panel/page | 5.71 | 4.5 | PASS |
| 111 | text | `c-primary` | 55% tint over glass-panel/page | 7.36 | 4.5 | PASS |
| 112 | text | `c-accent` | 55% tint over glass-panel/page | 5.08 | 4.5 | PASS |
| 113 | text | `c-success` | 55% tint over glass-panel/page | 5.81 | 4.5 | PASS |
| 114 | text | `c-warning` | 55% tint over glass-panel/page | 6.2 | 4.5 | PASS |
| 115 | text | `c-danger` | 55% tint over glass-panel/page | 6.87 | 4.5 | PASS |
| 116 | text | `c-text` | 55% tint over glass-panel-strong/page | 15.87 | 4.5 | PASS |
| 117 | text | `c-text-muted` | 55% tint over glass-panel-strong/page | 5.77 | 4.5 | PASS |
| 118 | text | `c-primary` | 55% tint over glass-panel-strong/page | 7.44 | 4.5 | PASS |
| 119 | text | `c-accent` | 55% tint over glass-panel-strong/page | 5.13 | 4.5 | PASS |
| 120 | text | `c-success` | 55% tint over glass-panel-strong/page | 5.87 | 4.5 | PASS |
| 121 | text | `c-warning` | 55% tint over glass-panel-strong/page | 6.26 | 4.5 | PASS |
| 122 | text | `c-danger` | 55% tint over glass-panel-strong/page | 6.94 | 4.5 | PASS |
| 123 | text | `c-text` | 80% tint over surface-raised | 15.32 | 4.5 | PASS |
| 124 | text | `c-text-muted` | 80% tint over surface-raised | 5.57 | 4.5 | PASS |
| 125 | text | `c-primary` | 80% tint over surface-raised | 7.18 | 4.5 | PASS |
| 126 | text | `c-accent` | 80% tint over surface-raised | 4.95 | 4.5 | PASS |
| 127 | text | `c-success` | 80% tint over surface-raised | 5.66 | 4.5 | PASS |
| 128 | text | `c-warning` | 80% tint over surface-raised | 6.04 | 4.5 | PASS |
| 129 | text | `c-danger` | 80% tint over surface-raised | 6.7 | 4.5 | PASS |
| 130 | text | `c-text` | 80% tint over glass-panel/page | 15.2 | 4.5 | PASS |
| 131 | text | `c-text-muted` | 80% tint over glass-panel/page | 5.52 | 4.5 | PASS |
| 132 | text | `c-primary` | 80% tint over glass-panel/page | 7.12 | 4.5 | PASS |
| 133 | text | `c-accent` | 80% tint over glass-panel/page | 4.91 | 4.5 | PASS |
| 134 | text | `c-success` | 80% tint over glass-panel/page | 5.62 | 4.5 | PASS |
| 135 | text | `c-warning` | 80% tint over glass-panel/page | 5.99 | 4.5 | PASS |
| 136 | text | `c-danger` | 80% tint over glass-panel/page | 6.65 | 4.5 | PASS |
| 137 | text | `c-text` | 80% tint over glass-panel-strong/page | 15.26 | 4.5 | PASS |
| 138 | text | `c-text-muted` | 80% tint over glass-panel-strong/page | 5.55 | 4.5 | PASS |
| 139 | text | `c-primary` | 80% tint over glass-panel-strong/page | 7.15 | 4.5 | PASS |
| 140 | text | `c-accent` | 80% tint over glass-panel-strong/page | 4.94 | 4.5 | PASS |
| 141 | text | `c-success` | 80% tint over glass-panel-strong/page | 5.64 | 4.5 | PASS |
| 142 | text | `c-warning` | 80% tint over glass-panel-strong/page | 6.02 | 4.5 | PASS |
| 143 | text | `c-danger` | 80% tint over glass-panel-strong/page | 6.68 | 4.5 | PASS |
| 144 | ui | `c-border-control` | bg | 4.22 | 3 | PASS |
| 145 | ui | `c-border-control` | surface | 4.56 | 3 | PASS |
| 146 | ui | `c-border-control` | surface-raised | 4.63 | 3 | PASS |
| 147 | ui | `c-focus` | bg | 7.49 | 3 | PASS |
| 148 | ui | `c-focus` | surface | 8.08 | 3 | PASS |
| 149 | ui | `c-focus` | surface-raised | 8.22 | 3 | PASS |
| 150 | ui | `c-focus` | tint | 6.93 | 3 | PASS |
| 151 | ui | `c-focus` | primary-soft | 6.88 | 3 | PASS |
| 152 | ui | `c-focus` | glass-panel/page | 7.91 | 3 | PASS |
| 153 | ui | `c-focus` | glass-panel-strong/page | 8.09 | 3 | PASS |
| 154 | ui | `c-focus` | modal/overlay/bg | 6.67 | 3 | PASS |
| 155 | ui | `c-focus-on-primary` | primary | 8.22 | 3 | PASS |
| 156 | ui | `c-focus-on-primary` | primary-hover | 10.17 | 3 | PASS |
| 157 | ui | `c-focus-on-primary` | primary-pressed | 12.64 | 3 | PASS |
| 158 | ui | `c-primary` | surface-raised | 8.22 | 3 | PASS |
| 159 | ui | `c-success` | surface-raised | 6.49 | 3 | PASS |
| 160 | ui | `c-warning` | surface-raised | 6.92 | 3 | PASS |
| 161 | ui | `c-danger` | surface-raised | 7.68 | 3 | PASS |
| 162 | ui | `c-chart-1` | bg | 7.49 | 3 | PASS |
| 163 | ui | `c-chart-1` | surface | 8.08 | 3 | PASS |
| 164 | ui | `c-chart-2` | bg | 5.17 | 3 | PASS |
| 165 | ui | `c-chart-2` | surface | 5.58 | 3 | PASS |
| 166 | ui | `c-primary` | track | 6 | 3 | PASS |
| 167 | decorative | `c-border` | bg | 1.31 | — | exempt |
| 168 | decorative | `c-border` | surface | 1.42 | — | exempt |
| 169 | decorative | `c-border` | surface-raised | 1.44 | — | exempt |

## dark

Text 143 · UI 23 · decorative 3 · failures 0

- Worst text pair: **c-text-muted on muted-soft** — 5.58:1 (min 4.5)
- Worst UI pair: **c-border-control on surface-raised** — 4.59:1 (min 3)
- Worst divider (exempt): c-border on surface-raised — 1.27:1
- Glass alpha sweep 0.68–0.84: worst text 6.57:1 at α=0.68 (`c-danger`); D1 §5.3 claim: ≥ 5.29:1

| # | Kind | Foreground | Background | Ratio | Min | Result |
|---:|---|---|---|---:|---:|---|
| 1 | text | `c-text` | bg | 17.19 | 4.5 | PASS |
| 2 | text | `c-text` | surface | 16.05 | 4.5 | PASS |
| 3 | text | `c-text` | surface-raised | 14.62 | 4.5 | PASS |
| 4 | text | `c-text` | tint | 16 | 4.5 | PASS |
| 5 | text | `c-text` | glass-panel/page | 16.37 | 4.5 | PASS |
| 6 | text | `c-text` | glass-panel/ambient-1 | 15.4 | 4.5 | PASS |
| 7 | text | `c-text` | glass-panel/ambient-2 | 15.83 | 4.5 | PASS |
| 8 | text | `c-text` | glass-panel-strong/page | 15.07 | 4.5 | PASS |
| 9 | text | `c-text` | glass-panel-strong/ambient-1 | 14.43 | 4.5 | PASS |
| 10 | text | `c-text` | glass-panel-strong/ambient-2 | 14.71 | 4.5 | PASS |
| 11 | text | `c-text` | modal/overlay/bg | 15.37 | 4.5 | PASS |
| 12 | text | `c-text` | primary-soft | 14.79 | 4.5 | PASS |
| 13 | text | `c-text` | success-soft | 14.61 | 4.5 | PASS |
| 14 | text | `c-text` | warning-soft | 14.4 | 4.5 | PASS |
| 15 | text | `c-text` | danger-soft | 15.47 | 4.5 | PASS |
| 16 | text | `c-text-muted` | bg | 7.41 | 4.5 | PASS |
| 17 | text | `c-text-muted` | surface | 6.92 | 4.5 | PASS |
| 18 | text | `c-text-muted` | surface-raised | 6.3 | 4.5 | PASS |
| 19 | text | `c-text-muted` | tint | 6.9 | 4.5 | PASS |
| 20 | text | `c-text-muted` | glass-panel/page | 7.05 | 4.5 | PASS |
| 21 | text | `c-text-muted` | glass-panel/ambient-1 | 6.64 | 4.5 | PASS |
| 22 | text | `c-text-muted` | glass-panel/ambient-2 | 6.82 | 4.5 | PASS |
| 23 | text | `c-text-muted` | glass-panel-strong/page | 6.5 | 4.5 | PASS |
| 24 | text | `c-text-muted` | glass-panel-strong/ambient-1 | 6.22 | 4.5 | PASS |
| 25 | text | `c-text-muted` | glass-panel-strong/ambient-2 | 6.34 | 4.5 | PASS |
| 26 | text | `c-text-muted` | modal/overlay/bg | 6.63 | 4.5 | PASS |
| 27 | text | `c-text-muted` | primary-soft | 6.38 | 4.5 | PASS |
| 28 | text | `c-text-muted` | success-soft | 6.3 | 4.5 | PASS |
| 29 | text | `c-text-muted` | warning-soft | 6.21 | 4.5 | PASS |
| 30 | text | `c-text-muted` | danger-soft | 6.67 | 4.5 | PASS |
| 31 | text | `c-primary` | bg | 9.41 | 4.5 | PASS |
| 32 | text | `c-primary` | surface | 8.79 | 4.5 | PASS |
| 33 | text | `c-primary` | surface-raised | 8.01 | 4.5 | PASS |
| 34 | text | `c-primary` | tint | 8.76 | 4.5 | PASS |
| 35 | text | `c-primary` | glass-panel/page | 8.96 | 4.5 | PASS |
| 36 | text | `c-primary` | glass-panel/ambient-1 | 8.43 | 4.5 | PASS |
| 37 | text | `c-primary` | glass-panel/ambient-2 | 8.67 | 4.5 | PASS |
| 38 | text | `c-primary` | glass-panel-strong/page | 8.25 | 4.5 | PASS |
| 39 | text | `c-primary` | glass-panel-strong/ambient-1 | 7.9 | 4.5 | PASS |
| 40 | text | `c-primary` | glass-panel-strong/ambient-2 | 8.06 | 4.5 | PASS |
| 41 | text | `c-primary` | modal/overlay/bg | 8.42 | 4.5 | PASS |
| 42 | text | `c-primary` | primary-soft | 8.1 | 4.5 | PASS |
| 43 | text | `c-primary` | success-soft | 8 | 4.5 | PASS |
| 44 | text | `c-primary` | warning-soft | 7.88 | 4.5 | PASS |
| 45 | text | `c-primary` | danger-soft | 8.47 | 4.5 | PASS |
| 46 | text | `c-accent` | bg | 9.03 | 4.5 | PASS |
| 47 | text | `c-accent` | surface | 8.43 | 4.5 | PASS |
| 48 | text | `c-accent` | surface-raised | 7.68 | 4.5 | PASS |
| 49 | text | `c-accent` | tint | 8.4 | 4.5 | PASS |
| 50 | text | `c-accent` | glass-panel/page | 8.6 | 4.5 | PASS |
| 51 | text | `c-accent` | glass-panel/ambient-1 | 8.09 | 4.5 | PASS |
| 52 | text | `c-accent` | glass-panel/ambient-2 | 8.31 | 4.5 | PASS |
| 53 | text | `c-accent` | glass-panel-strong/page | 7.91 | 4.5 | PASS |
| 54 | text | `c-accent` | glass-panel-strong/ambient-1 | 7.58 | 4.5 | PASS |
| 55 | text | `c-accent` | glass-panel-strong/ambient-2 | 7.73 | 4.5 | PASS |
| 56 | text | `c-accent` | modal/overlay/bg | 8.07 | 4.5 | PASS |
| 57 | text | `c-accent` | primary-soft | 7.77 | 4.5 | PASS |
| 58 | text | `c-accent` | success-soft | 7.67 | 4.5 | PASS |
| 59 | text | `c-accent` | warning-soft | 7.56 | 4.5 | PASS |
| 60 | text | `c-accent` | danger-soft | 8.13 | 4.5 | PASS |
| 61 | text | `c-success` | bg | 9.82 | 4.5 | PASS |
| 62 | text | `c-success` | surface | 9.17 | 4.5 | PASS |
| 63 | text | `c-success` | surface-raised | 8.35 | 4.5 | PASS |
| 64 | text | `c-success` | success-soft | 8.34 | 4.5 | PASS |
| 65 | text | `c-success` | glass-panel/page | 9.35 | 4.5 | PASS |
| 66 | text | `c-success` | glass-panel/ambient-1 | 8.8 | 4.5 | PASS |
| 67 | text | `c-success` | glass-panel/ambient-2 | 9.04 | 4.5 | PASS |
| 68 | text | `c-success` | glass-panel-strong/page | 8.61 | 4.5 | PASS |
| 69 | text | `c-success` | glass-panel-strong/ambient-1 | 8.24 | 4.5 | PASS |
| 70 | text | `c-success` | glass-panel-strong/ambient-2 | 8.4 | 4.5 | PASS |
| 71 | text | `c-success` | modal/overlay/bg | 8.78 | 4.5 | PASS |
| 72 | text | `c-warning` | bg | 11.12 | 4.5 | PASS |
| 73 | text | `c-warning` | surface | 10.38 | 4.5 | PASS |
| 74 | text | `c-warning` | surface-raised | 9.46 | 4.5 | PASS |
| 75 | text | `c-warning` | warning-soft | 9.31 | 4.5 | PASS |
| 76 | text | `c-warning` | glass-panel/page | 10.59 | 4.5 | PASS |
| 77 | text | `c-warning` | glass-panel/ambient-1 | 9.96 | 4.5 | PASS |
| 78 | text | `c-warning` | glass-panel/ambient-2 | 10.24 | 4.5 | PASS |
| 79 | text | `c-warning` | glass-panel-strong/page | 9.75 | 4.5 | PASS |
| 80 | text | `c-warning` | glass-panel-strong/ambient-1 | 9.33 | 4.5 | PASS |
| 81 | text | `c-warning` | glass-panel-strong/ambient-2 | 9.51 | 4.5 | PASS |
| 82 | text | `c-warning` | modal/overlay/bg | 9.94 | 4.5 | PASS |
| 83 | text | `c-danger` | bg | 7.16 | 4.5 | PASS |
| 84 | text | `c-danger` | surface | 6.69 | 4.5 | PASS |
| 85 | text | `c-danger` | surface-raised | 6.09 | 4.5 | PASS |
| 86 | text | `c-danger` | danger-soft | 6.45 | 4.5 | PASS |
| 87 | text | `c-danger` | glass-panel/page | 6.82 | 4.5 | PASS |
| 88 | text | `c-danger` | glass-panel/ambient-1 | 6.42 | 4.5 | PASS |
| 89 | text | `c-danger` | glass-panel/ambient-2 | 6.59 | 4.5 | PASS |
| 90 | text | `c-danger` | glass-panel-strong/page | 6.28 | 4.5 | PASS |
| 91 | text | `c-danger` | glass-panel-strong/ambient-1 | 6.01 | 4.5 | PASS |
| 92 | text | `c-danger` | glass-panel-strong/ambient-2 | 6.13 | 4.5 | PASS |
| 93 | text | `c-danger` | modal/overlay/bg | 6.4 | 4.5 | PASS |
| 94 | text | `c-text-muted` | muted-soft | 5.58 | 4.5 | PASS |
| 95 | text | `c-primary-text` | primary | 8.44 | 4.5 | PASS |
| 96 | text | `c-primary-text` | primary-hover | 10.13 | 4.5 | PASS |
| 97 | text | `c-primary-text` | primary-pressed | 11.3 | 4.5 | PASS |
| 98 | text | `c-on-brand` | brand-panel | 15.04 | 4.5 | PASS |
| 99 | text | `c-on-brand-muted` | brand-panel | 7.91 | 4.5 | PASS |
| 100 | text | `#FFFFFF (glyph)` | video-scrim over white frame | 5.74 | 4.5 | PASS |
| 101 | text | `#FFFFFF (glyph)` | video-scrim over black frame | 21 | 4.5 | PASS |
| 102 | text | `c-text` | 55% tint over surface-raised | 15.4 | 4.5 | PASS |
| 103 | text | `c-text-muted` | 55% tint over surface-raised | 6.64 | 4.5 | PASS |
| 104 | text | `c-primary` | 55% tint over surface-raised | 8.43 | 4.5 | PASS |
| 105 | text | `c-accent` | 55% tint over surface-raised | 8.08 | 4.5 | PASS |
| 106 | text | `c-success` | 55% tint over surface-raised | 8.79 | 4.5 | PASS |
| 107 | text | `c-warning` | 55% tint over surface-raised | 9.96 | 4.5 | PASS |
| 108 | text | `c-danger` | 55% tint over surface-raised | 6.41 | 4.5 | PASS |
| 109 | text | `c-text` | 55% tint over glass-panel/page | 16.17 | 4.5 | PASS |
| 110 | text | `c-text-muted` | 55% tint over glass-panel/page | 6.97 | 4.5 | PASS |
| 111 | text | `c-primary` | 55% tint over glass-panel/page | 8.85 | 4.5 | PASS |
| 112 | text | `c-accent` | 55% tint over glass-panel/page | 8.49 | 4.5 | PASS |
| 113 | text | `c-success` | 55% tint over glass-panel/page | 9.23 | 4.5 | PASS |
| 114 | text | `c-warning` | 55% tint over glass-panel/page | 10.46 | 4.5 | PASS |
| 115 | text | `c-danger` | 55% tint over glass-panel/page | 6.74 | 4.5 | PASS |
| 116 | text | `c-text` | 55% tint over glass-panel-strong/page | 15.59 | 4.5 | PASS |
| 117 | text | `c-text-muted` | 55% tint over glass-panel-strong/page | 6.72 | 4.5 | PASS |
| 118 | text | `c-primary` | 55% tint over glass-panel-strong/page | 8.54 | 4.5 | PASS |
| 119 | text | `c-accent` | 55% tint over glass-panel-strong/page | 8.19 | 4.5 | PASS |
| 120 | text | `c-success` | 55% tint over glass-panel-strong/page | 8.9 | 4.5 | PASS |
| 121 | text | `c-warning` | 55% tint over glass-panel-strong/page | 10.08 | 4.5 | PASS |
| 122 | text | `c-danger` | 55% tint over glass-panel-strong/page | 6.49 | 4.5 | PASS |
| 123 | text | `c-text` | 80% tint over surface-raised | 15.73 | 4.5 | PASS |
| 124 | text | `c-text-muted` | 80% tint over surface-raised | 6.78 | 4.5 | PASS |
| 125 | text | `c-primary` | 80% tint over surface-raised | 8.62 | 4.5 | PASS |
| 126 | text | `c-accent` | 80% tint over surface-raised | 8.26 | 4.5 | PASS |
| 127 | text | `c-success` | 80% tint over surface-raised | 8.99 | 4.5 | PASS |
| 128 | text | `c-warning` | 80% tint over surface-raised | 10.18 | 4.5 | PASS |
| 129 | text | `c-danger` | 80% tint over surface-raised | 6.55 | 4.5 | PASS |
| 130 | text | `c-text` | 80% tint over glass-panel/page | 16.07 | 4.5 | PASS |
| 131 | text | `c-text-muted` | 80% tint over glass-panel/page | 6.93 | 4.5 | PASS |
| 132 | text | `c-primary` | 80% tint over glass-panel/page | 8.8 | 4.5 | PASS |
| 133 | text | `c-accent` | 80% tint over glass-panel/page | 8.44 | 4.5 | PASS |
| 134 | text | `c-success` | 80% tint over glass-panel/page | 9.18 | 4.5 | PASS |
| 135 | text | `c-warning` | 80% tint over glass-panel/page | 10.4 | 4.5 | PASS |
| 136 | text | `c-danger` | 80% tint over glass-panel/page | 6.7 | 4.5 | PASS |
| 137 | text | `c-text` | 80% tint over glass-panel-strong/page | 15.82 | 4.5 | PASS |
| 138 | text | `c-text-muted` | 80% tint over glass-panel-strong/page | 6.82 | 4.5 | PASS |
| 139 | text | `c-primary` | 80% tint over glass-panel-strong/page | 8.66 | 4.5 | PASS |
| 140 | text | `c-accent` | 80% tint over glass-panel-strong/page | 8.31 | 4.5 | PASS |
| 141 | text | `c-success` | 80% tint over glass-panel-strong/page | 9.04 | 4.5 | PASS |
| 142 | text | `c-warning` | 80% tint over glass-panel-strong/page | 10.23 | 4.5 | PASS |
| 143 | text | `c-danger` | 80% tint over glass-panel-strong/page | 6.59 | 4.5 | PASS |
| 144 | ui | `c-border-control` | bg | 5.4 | 3 | PASS |
| 145 | ui | `c-border-control` | surface | 5.04 | 3 | PASS |
| 146 | ui | `c-border-control` | surface-raised | 4.59 | 3 | PASS |
| 147 | ui | `c-focus` | bg | 9.41 | 3 | PASS |
| 148 | ui | `c-focus` | surface | 8.79 | 3 | PASS |
| 149 | ui | `c-focus` | surface-raised | 8.01 | 3 | PASS |
| 150 | ui | `c-focus` | tint | 8.76 | 3 | PASS |
| 151 | ui | `c-focus` | primary-soft | 8.1 | 3 | PASS |
| 152 | ui | `c-focus` | glass-panel/page | 8.96 | 3 | PASS |
| 153 | ui | `c-focus` | glass-panel-strong/page | 8.25 | 3 | PASS |
| 154 | ui | `c-focus` | modal/overlay/bg | 8.42 | 3 | PASS |
| 155 | ui | `c-focus-on-primary` | primary | 8.44 | 3 | PASS |
| 156 | ui | `c-focus-on-primary` | primary-hover | 10.13 | 3 | PASS |
| 157 | ui | `c-focus-on-primary` | primary-pressed | 11.3 | 3 | PASS |
| 158 | ui | `c-primary` | surface-raised | 8.01 | 3 | PASS |
| 159 | ui | `c-success` | surface-raised | 8.35 | 3 | PASS |
| 160 | ui | `c-warning` | surface-raised | 9.46 | 3 | PASS |
| 161 | ui | `c-danger` | surface-raised | 6.09 | 3 | PASS |
| 162 | ui | `c-chart-1` | bg | 9.41 | 3 | PASS |
| 163 | ui | `c-chart-1` | surface | 8.79 | 3 | PASS |
| 164 | ui | `c-chart-2` | bg | 9.03 | 3 | PASS |
| 165 | ui | `c-chart-2` | surface | 8.43 | 3 | PASS |
| 166 | ui | `c-primary` | track | 7.32 | 3 | PASS |
| 167 | decorative | `c-border` | bg | 1.49 | — | exempt |
| 168 | decorative | `c-border` | surface | 1.39 | — | exempt |
| 169 | decorative | `c-border` | surface-raised | 1.27 | — | exempt |

