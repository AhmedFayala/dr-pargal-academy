# Motion enumeration — `apps/admin/src/styles/app.css`

Transitions **14**, animations **8**, maximum transition **140 ms**, maximum non-spinner animation **280 ms**, limit **320 ms**. Failures: **0**; runtime: **0**.

## Transitions

| Line | Selector | Property | Duration | Token |
|---:|---|---|---:|---|
| 108 | `.skip-link` | transform | 140 ms | --motion-fast |
| 342 | `.menu__item` | background-color | 140 ms | --motion-fast |
| 417 | `.nav-item` | background-color | 140 ms | --motion-fast |
| 491 | `.bottombar__item` | background-color | 140 ms | --motion-fast |
| 630 | `.btn` | background-color | 90 ms | --motion-micro |
| 630 | `.btn` | border-color | 140 ms | --motion-fast |
| 630 | `.btn` | color | 140 ms | --motion-fast |
| 738 | `.icon-btn` | background-color | 140 ms | --motion-fast |
| 770 | `.lang-toggle` | background-color | 140 ms | --motion-fast |
| 959 | `.table tbody tr` | background-color | 140 ms | --motion-fast |
| 1071 | `.tab` | color | 140 ms | --motion-fast |
| 1104 | `.field__control` | border-color | 140 ms | --motion-fast |
| 1256 | `.choice__input--switch` | background-color | 140 ms | --motion-fast |
| 1780 | `.tooltip__bubble` | opacity | 140 ms | --motion-fast |

## Animations

| Line | Selector | Name | Duration | Iterations | Animated properties |
|---:|---|---|---:|---|---|
| 714 | `.btn__spinner, .search__spinner` | spin | 900 ms | infinite | transform |
| 1334 | `.modal` | modal-enter | 240 ms | 1 | opacity, transform |
| 1385 | `.drawer--end` | drawer-in-end | 280 ms | 1 | transform |
| 1390 | `.drawer--start` | drawer-in-start | 280 ms | 1 | transform |
| 1423 | `.overlay-layer--closing .modal` | modal-exit | 160 ms | 1 | opacity, transform |
| 1427 | `.overlay-layer--closing .drawer--end` | drawer-out-end | 160 ms | 1 | transform |
| 1431 | `.overlay-layer--closing .drawer--start` | drawer-out-start | 160 ms | 1 | transform |
| 1566 | `.toast` | toast-in | 180 ms | 1 | opacity, transform |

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
| More sheet | 390 | yes | 0 | none |
| Navigation drawer | 768 | no | 1 | drawer-in-start:280ms |
| Navigation drawer | 768 | yes | 1 | drawer-in-start:0.01ms |
| Control hover | 1024 | no | 5 | background-color:90ms, border-bottom-color:140ms, border-left-color:140ms, border-right-color:140ms, border-top-color:140ms |

