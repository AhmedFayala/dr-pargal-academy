# Increment 2 — contract publication pipeline

```mermaid
flowchart LR
  subgraph contracts["packages/contracts (zod only)"]
    S["Zod schemas + types<br/>errors, auth, consent,<br/>app-config, entitlements,<br/>admin-auth"]
    O["OPERATIONS<br/>method, path, schemas,<br/>response codes, security"]
  end

  subgraph gen["tools/contracts-gen (dev only)"]
    R["zod-to-openapi 9.1.0"]
    T["openapi-typescript 7.13.0"]
  end

  J["openapi.v1.json<br/>OpenAPI 3.1.0 snapshot"]
  C["src/generated/openapi.ts<br/>@dr-pargal/contracts/client"]

  A["services/api<br/>validators + error envelope"]
  I["packages/i18n<br/>error.* / validation.* ar+en"]
  U["admin + mobile clients<br/>compiled types"]

  S --> R
  O --> R
  R --> J
  J --> T
  T --> C
  S --> A
  C --> U
  I -. coverage test .- S
  J -. byte compare .- CI["CI pnpm contracts:check"]
  C -. byte compare .- CI
```

- The generator runs only at build time; `contracts` keeps `zod` as its only runtime dependency.
- The OpenAPI document is the review artifact; the generated client is the compile-time coupling for every consumer.
- CI fails when a schema edit is not regenerated, so the snapshot cannot drift.
