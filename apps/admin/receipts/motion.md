# Motion enumeration — `apps/admin/src/styles/app.css`

Transitions **14**, animations **8**, maximum transition **140 ms**, maximum non-spinner animation **280 ms**, limit **320 ms**. Failures: **0**; runtime: **0**.

## Transitions

| Line | Selector | Property | Duration | Token |
|---:|---|---|---:|---|
| 108 | `.skip-link` | transform | 140 ms | --motion-fast |
| 327 | `.menu__item` | background-color | 140 ms | --motion-fast |
| 402 | `.nav-item` | background-color | 140 ms | --motion-fast |
| 476 | `.bottombar__item` | background-color | 140 ms | --motion-fast |
| 615 | `.btn` | background-color | 90 ms | --motion-micro |
| 615 | `.btn` | border-color | 140 ms | --motion-fast |
| 615 | `.btn` | color | 140 ms | --motion-fast |
| 723 | `.icon-btn` | background-color | 140 ms | --motion-fast |
| 755 | `.lang-toggle` | background-color | 140 ms | --motion-fast |
| 944 | `.table tbody tr` | background-color | 140 ms | --motion-fast |
| 1056 | `.tab` | color | 140 ms | --motion-fast |
| 1089 | `.field__control` | border-color | 140 ms | --motion-fast |
| 1241 | `.choice__input--switch` | background-color | 140 ms | --motion-fast |
| 1765 | `.tooltip__bubble` | opacity | 140 ms | --motion-fast |

## Animations

| Line | Selector | Name | Duration | Iterations | Animated properties |
|---:|---|---|---:|---|---|
| 699 | `.btn__spinner, .search__spinner` | spin | 900 ms | infinite | transform |
| 1319 | `.modal` | modal-enter | 240 ms | 1 | opacity, transform |
| 1370 | `.drawer--end` | drawer-in-end | 280 ms | 1 | transform |
| 1375 | `.drawer--start` | drawer-in-start | 280 ms | 1 | transform |
| 1408 | `.overlay-layer--closing .modal` | modal-exit | 160 ms | 1 | opacity, transform |
| 1412 | `.overlay-layer--closing .drawer--end` | drawer-out-end | 160 ms | 1 | transform |
| 1416 | `.overlay-layer--closing .drawer--start` | drawer-out-start | 160 ms | 1 | transform |
| 1551 | `.toast` | toast-in | 180 ms | 1 | opacity, transform |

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

