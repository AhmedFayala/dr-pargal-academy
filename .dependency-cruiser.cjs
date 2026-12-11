/** Dependency boundaries from docs/architecture/repo-structure.md (ADR-0002). */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular imports make build order and reasoning unstable.",
      from: {},
      to: { circular: true },
    },
    {
      name: "contracts-purity",
      severity: "error",
      comment:
        "contracts may depend on zod only; never on db, core, services, or apps. The boundary-violation fixture is the canary that proves this rule bites.",
      from: { path: "^(packages/contracts|tools/fixtures/boundary-violation)/" },
      to: { path: "^(packages/(db|core|design-tokens|i18n)|services/|apps/)" },
    },
    {
      name: "core-purity",
      severity: "error",
      comment: "core is pure domain: no db, services, or apps.",
      from: { path: "^packages/core/" },
      to: { path: "^(packages/(db|design-tokens|i18n)|services/|apps/)" },
    },
    {
      name: "db-boundary",
      severity: "error",
      comment: "db may depend on contracts and core types, never on services or apps.",
      from: { path: "^packages/db/" },
      to: { path: "^(packages/(design-tokens|i18n)|services/|apps/)" },
    },
    {
      name: "api-boundary",
      severity: "error",
      comment: "api may depend on contracts, core, db, config; never on an app.",
      from: { path: "^services/api/" },
      to: { path: "^apps/" },
    },
    {
      name: "worker-boundary",
      severity: "error",
      comment: "worker may not depend on apps or on api internals.",
      from: { path: "^services/worker/" },
      to: { path: "^(apps/|services/api/)" },
    },
    {
      name: "services-not-ui",
      severity: "error",
      comment:
        "design-tokens are UI foundations for apps only. i18n catalogs are shared content, not UI: services may render transactional email from them (ADR-0021 item 10).",
      from: { path: "^services/" },
      to: { path: "^packages/design-tokens/" },
    },
    {
      name: "apps-contracts-only",
      severity: "error",
      comment:
        "apps consume contracts, design-tokens, and i18n; never db, core, or services.",
      from: { path: "^apps/" },
      to: { path: "^(packages/(db|core)|services/)" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
