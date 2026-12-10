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
      to: { path: "^(packages/(db|core)|services/|apps/)" },
    },
    {
      name: "core-purity",
      severity: "error",
      comment: "core is pure domain: no db, services, or apps.",
      from: { path: "^packages/core/" },
      to: { path: "^(packages/db|services/|apps/)" },
    },
    {
      name: "db-boundary",
      severity: "error",
      comment: "db may depend on contracts and core types, never on services or apps.",
      from: { path: "^packages/db/" },
      to: { path: "^(services/|apps/)" },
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
      name: "apps-contracts-only",
      severity: "error",
      comment: "apps consume contracts only; never db, core, or services.",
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
