# Motion enumeration — `apps/admin/src/styles/app.css`

Transitions **19**, animations **12**, maximum transition **180 ms**, maximum non-spinner animation **280 ms**, limit **320 ms**. Failures: **0**; runtime: **0**.

## Transitions

| Line | Selector | Property | Duration | Token |
|---:|---|---|---:|---|
| 108 | `.skip-link` | transform | 140 ms | --motion-fast |
| 445 | `.menu__item` | background-color | 140 ms | --motion-fast |
| 520 | `.nav-item` | background-color | 140 ms | --motion-fast |
| 594 | `.bottombar__item` | background-color | 140 ms | --motion-fast |
| 742 | `.btn` | background-color | 90 ms | --motion-micro |
| 742 | `.btn` | border-color | 140 ms | --motion-fast |
| 742 | `.btn` | color | 140 ms | --motion-fast |
| 851 | `.icon-btn` | background-color | 140 ms | --motion-fast |
| 883 | `.lang-toggle` | background-color | 140 ms | --motion-fast |
| 1100 | `.table tbody tr` | background-color | 140 ms | --motion-fast |
| 1279 | `.tab` | color | 140 ms | --motion-fast |
| 1312 | `.field__control` | border-color | 140 ms | --motion-fast |
| 1631 | `.choice__input--switch` | background-color | 140 ms | --motion-fast |
| 1685 | `.otp-paste` | color | 140 ms | --motion-fast |
| 1717 | `.otp-paste__face` | color | 140 ms | --motion-fast |
| 1717 | `.otp-paste__face` | border-color | 140 ms | --motion-fast |
| 1815 | `.otp__cell` | border-color | 140 ms | --motion-fast |
| 2396 | `.tooltip__bubble` | opacity | 140 ms | --motion-fast |
| 2711 | `.signin__form--leaving` | opacity | 180 ms | --motion-base |

## Animations

| Line | Selector | Name | Duration | Iterations | Animated properties |
|---:|---|---|---:|---|---|
| 827 | `.btn__spinner, .search__spinner` | spin | 900 ms | infinite | transform |
| 1744 | `.otp-paste__spinner` | spin | 900 ms | infinite | transform |
| 1763 | `.otp-field[data-phase="success"] .otp-paste__face svg` | otp-check-in | 140 ms | 1 | opacity, transform |
| 1852 | `.otp__cell--enter` | otp-cell-in | 90 ms | 1 | opacity, transform |
| 1857 | `.otp--shake` | otp-shake | 180 ms | 1 | transform |
| 1950 | `.modal` | modal-enter | 240 ms | 1 | opacity, transform |
| 2001 | `.drawer--end` | drawer-in-end | 280 ms | 1 | transform |
| 2006 | `.drawer--start` | drawer-in-start | 280 ms | 1 | transform |
| 2039 | `.overlay-layer--closing .modal` | modal-exit | 160 ms | 1 | opacity, transform |
| 2043 | `.overlay-layer--closing .drawer--end` | drawer-out-end | 160 ms | 1 | transform |
| 2047 | `.overlay-layer--closing .drawer--start` | drawer-out-start | 160 ms | 1 | transform |
| 2182 | `.toast` | toast-in | 180 ms | 1 | opacity, transform |

## Reduced motion

- blockPresent: **true**
- zeroesAnimationDuration: **true**
- zeroesTransitionDuration: **true**
- stopsIteration: **true**
- scrollBehaviorAuto: **true**
- resetsTransforms: **true**
- spinnerExceptionDocumented: **true**

## Runtime `document.getAnimations()`

| Interaction | Viewport | Reduced motion | Animations | Detail |
|---|---:|---|---:|---|
| More sheet | 390 | no | 1 | drawer-in-end-rtl:280ms |
| More sheet | 390 | yes | 1 | drawer-in-end-rtl:0.01ms |
| Navigation drawer | 768 | no | 1 | drawer-in-start:280ms |
| Navigation drawer | 768 | yes | 1 | drawer-in-start:0.01ms |
| Control hover | 1024 | no | 5 | background-color:90ms, border-bottom-color:140ms, border-left-color:140ms, border-right-color:140ms, border-top-color:140ms |

