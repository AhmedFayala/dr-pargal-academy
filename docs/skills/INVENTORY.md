# Skills, Plugins, and MCP Inventory

**Status:** Phase 1 approved, pre-implementation.
**Owner:** Ahmed (Lead Architect). **Executor:** Hermes.
**Verification basis:** registry scan of 141 `SKILL.md` files, plugin metadata, and the live MCP configuration on `myai`, 2026-12-10.

This document declares every capability the project depends on, the phase in which it enters, and the proof that keeps it. It is an inventory, not an installation order. It does not authorize a new service, listener, credential, or paid dependency; those stay owner decisions.

## 1. Entry rules

1. **Enter by phase.** A tool enters when the gate that needs it is due, not before (`AGENTS.md` §Tool adoption).
2. **Pin, never float.** Every entry names a version or a source commit. No bulk installs, no auto-updates, no Watchtower. A newest-major adoption is a proof obligation with a documented fallback.
3. **Name the permission.** Each entry states what it may touch. Nothing here widens the public surface: UFW stays `22/tcp`, and project services bind loopback behind the tunnel.
4. **Installed is not proven.** A capability stays only while its proof is reproducible. The proof column is the acceptance test, not a description.
5. **Owner approval** is required for an entry that adds a service, a listener, a credential scope, a paid dependency, or a protected-path change.

## 2. MCP services

| Service | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| Hindsight bank `hermes-myai` | v1.2.1, `https://api-memory.ahmedsaleh.pro/mcp/hermes-myai/` | Durable project memory: recall, retain, reflect, pages | P0 → P5 | Read/write `project:dr-pargal-academy` units; TLS egress to Host B; tenant key read from `$HERMES_HOME/.env`; no repository write | Cold start 2026-12-10: 12 source documents / 73 units returned; fingerprint, buckets, and next action matched live state. A retain is accepted only after `get_operation` completes and a scoped recall returns the new document |
| Context7 | 4.4.4, npm `context7-mcp`, stdio | Version-matched library documentation for pinned dependencies | P1 → P3 | Read-only HTTPS to Context7; `CONTEXT7_API_KEY` from the environment; no filesystem access | `resolve_library_id` + `query_docs` returns documentation for the pinned major (for example Hono 4.x) before a version decision is recorded |

## 3. Plugins

| Plugin | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| advanced-delegation | 1.1.0, pin `13b2c1c9c8204bf333df240b2aacf98c3e6250b7` (`hermes-official-plugins`) | Named model and profile routes for `delegate_task` children | P1 | Spawns isolated subagents with terminal and repository access; opens no listener | A child returns an `output_schema`-valid receipt and the parent re-runs the verification command itself |
| engram | 1.0.0, `/root/.hermes/plugins/engram` — **dormant** | Retired dual-tier memory provider | Not used | Would require `engram.service` and `/run/engram/engram.sock`; both absent | Not proven and not enabled. The Hindsight bank is the only memory plane |

## 4. Phase 1 capabilities

### 4.1 Governance and session control

| Skill | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| hindsight-memory | 1.3.0, local | Bank protocol: scope tags, recall, retain, audit, pages | P0 → P5 | Bank read/write; reads `$HERMES_HOME/.env`; no secret output | Every retained card is confirmed by `get_operation` and a scoped read-back; cold-start recall reconstructs the project |
| context-engineering | registry, no frontmatter version | Keep the session inside the 350k–450k context rule and the handoff complete | P1 → P5 | Reads session and agent configuration; no production access | Session closes inside the band with a handoff that a fresh session can execute, not a summary |
| hermes-agent | 3.3.0, local | Runtime, configuration, tools, and gateway operations | P1 → P5 | Reads and writes `$HERMES_HOME`; a gateway restart is Red | `hermes --version` matches the running gateway, and a configuration change is observed in a new agent construction |
| using-agent-skills | registry, no frontmatter version | Skill discovery discipline at session start | P1 → P5 | None | The session's chosen skills are named before work begins; no unskilled ad hoc procedure for a covered task |
| find-skills | 1.0.0, skills.sh wrapper pinned 1.10.1 | Find and vet installable skills before adopting one | P1 → P5 | Network read; install gate `SKILLS_INSTALL_APPROVED` | A candidate record carries source, pin, license, permissions, and a rollback before any install |
| third-party-skill-adoption | 1.0.0, local | Gated adoption of external skills and tools | P1 → P5 | Install and pin; owner approval for a new dependency | Adoption receipt with pin, proof run, and removal command |
| read-only-memory-bank-audit | 1.0, local | Audit bank state without writing | P1 close | Read-only MCP/REST | Audit report with zero write calls and a before/after unit count |
| operational-discovery-audit | 1.0.0, local | Read-only estate discovery before a deploy or migration | P1 → P5 | Read-only shell: units, containers, ports, disk | Inventory diff before/after with no mutation and no foreign-unit contact |
| estate-maintenance | 1.1.0, local | Pre-flight state and cleanup of agent-owned scratch | P1 → P5 | Agent scratch and caches only; no project data | Pre-flight checklist with disk and service counts before and after |
| host-tooling-audit | 1.0, local | Verify the pinned toolchain actually installed | P1 | Read-only | Version table matches ADR-0002 and the lockfile |
| host-capacity-audit | 1.0, local | CPU, RAM, and disk headroom | P1 sizing, P2 4K | Read-only | Measurement report checked against the ADR-0003 caps and the disk floor |

### 4.2 Decisions and documentation

| Skill | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| architecture | Anthropic suite, repo `ab4cb1c` | Author and evaluate ADRs | P0 → P5 | Writes `docs/adr/` (protected path → owner approval) | An ADR with context, decision, rejected alternatives, consequences, and status |
| system-design | Anthropic suite, repo `ab4cb1c` | Design notes before an interface or service lands | P1 → P3 | Writes `docs/architecture/` | Design note with alternatives and a boundary diagram that matches the code |
| documentation-and-adrs | registry, no frontmatter version | Keep the ADR register and supersession chain correct | P1 → P5 | Writes `docs/` | The ADR index shows every status and no accepted ADR is rewritten |
| documentation | Anthropic suite, repo `ab4cb1c` | Operator and user documentation | P1 → P5 | Writes `docs/` | A runbook executed successfully by a session that did not write it |
| spec-driven-development | registry, no frontmatter version | Write the spec before the code | P1 → P5 | Writes `docs/specs/` | A spec with checkable acceptance criteria that the test names map to |
| planning-and-task-breakdown | registry, no frontmatter version | Turn a spec into ordered, checkable increments | P1 → P5 | None | Every increment has a done condition, tests, and the evidence its PR will carry |
| doubt-driven-development | registry, no frontmatter version | Fresh-context adversarial review before a non-trivial decision stands | P1, at schema, auth, and ledger design | Spawns a review child; reads the design | A review note that names objections and their dispositions, including the ones accepted |
| independent-engineering-review | registry, no frontmatter version | Adversarial review at the Phase 1 exit | P1 exit | Read-only review; no production write | Review report with findings, severity, and the fix or waiver for each |
| execution-blueprint | registry, no frontmatter version | Handoff blueprint for the next session or executor | P1 close | Writes `docs/` | A fresh session reconstructs the task from the blueprint without conversation history |

### 4.3 Build, test, and review

| Skill | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| git-workflow-and-versioning | 1.1.1, local | Branch, commit, and release discipline | P1 → P5 | Git write to a branch; never a direct `main` push | PR with Conventional Commits and green checks on the head SHA |
| github | 2.0.0, local | `gh` CLI for PRs, issues, rulesets, and settings read-back | P1 → P5 | Owner token scopes; merge is gated by the ruleset | Every GitHub claim is read back from the API after the write |
| incremental-implementation | registry, no frontmatter version | Thin, independently verifiable slices | P1 → P5 | Repository write | Each PR is revertible on its own and leaves `main` green |
| test-driven-development | 2.0.0, local | RED → GREEN → REFACTOR | P1 → P5 | Repository write | The failing test output exists before the implementation; the same test passes after |
| testing-strategy | Anthropic suite, repo `ab4cb1c` | Test plan by risk and level | P1 | None | Plan maps each risk to a test level; CI reports discovered/passed/failed counts |
| isolated-db-fixtures | 1.0.0, local | Throwaway database clone per test run | P1 → P3 | Creates and drops scratch databases; never the project database | Test run names a distinct scratch DB and teardown is verified by a failed reconnect |
| api-and-interface-design | registry, no frontmatter version | Contract-first API and module boundaries | P1 → P3 | Writes `packages/contracts` | OpenAPI diff reviewed; generated clients compile against the new contract |
| node-inspect-debugger | 1.0.0, local | Node.js debugging over CDP | P1 → P3 | Debug port on loopback only | Breakpoint hit and variable inspected in a local session; port closed after |
| systematic-debugging | 2.0.0, local | Root cause before a fix | P1 → P5 | Read-only logs and state; no production experiment | Timeline, discriminating test, and the recorded negative result |
| code-review-and-quality | registry, no frontmatter version | Multi-axis review: security, correctness, performance | P1 → P5 | Read-only | Review artifact with severity and disposition per finding |
| code-review | Anthropic suite, repo `ab4cb1c` | Diff-level PR review | P1 → P5 | Read-only | Findings cite file and line; no finding is left unresolved |
| requesting-code-review | 2.1.0, local | Pre-commit gate: scan, quality, auto-fix | P1 → P5 | Runs local scanners; writes only the branch | Gate report attached to the PR head |
| code-simplification | registry, no frontmatter version | Refactor for clarity without behavior change | P2 → P5 | Repository write | Tests unchanged and green; diff reviewed for scope |
| codebase-inspection | 1.0.0, local | LOC, language mix, and test ratios | P1 late | Read-only | `pygount` report compared with the package budget |
| constraint-driven-development | registry, no frontmatter version | Write the quality bar as a contract and enforce it | P1 | Writes `docs/` and CI checks | Constraints file plus a CI step that fails on a lowered bar |

### 4.4 Security

Static review is the default. Dynamic testing runs only against an owner-authorized target inside the SOUL L-09 allowlist (`127.0.0.1`, `localhost`, `staging.ahmedsaleh.pro`) with an explicit Red authorization for that target.

| Skill | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| security-and-hardening | registry, no frontmatter version | Threat model and hardening at every trust boundary | P1 → P5 | Repository write; `docs/security/` is a protected path | Threat model per boundary; each mitigation has a test or a config assertion |
| api-security-testing | Strix suite, `strix-agent` 1.7.0 | API security test: authz, input, rate limits | P1 exit, P2 | Network to the target; LLM key; sandbox container | `strix_runs/<run>/` report with verdict and reproducible findings |
| penetration-testing-with-strix | Strix suite, `strix-agent` 1.7.0 | Staging pentest, static first | P1 exit | Static: repository read. Dynamic: authorized target only | Scan directory plus a verdict; dynamic run cites the authorization |
| owasp-top-10-testing | Strix suite, `strix-agent` 1.7.0 | OWASP Top 10 coverage on the API and admin surface | P2 | Same as above | Per-category evidence table with pass, fail, or not-applicable |
| find-security-vulnerabilities-in-code | Strix suite, `strix-agent` 1.7.0 | White-box review of the repository | P1 → P5 | Repository read; LLM key | Findings with file and line, severity, and a reproduction |
| fix-security-vulnerabilities-with-strix | Strix suite, `strix-agent` 1.7.0 | Fix a confirmed finding | When a finding exists | Repository write on a branch | Regression test fails before the fix and passes after; re-scan clears the finding |
| application-security-testing | Strix suite, `strix-agent` 1.7.0 | Whole-product AppSec plan | P5 | Same as above | Coverage matrix across API, admin, mobile, and infrastructure |
| web-app-penetration-testing | Strix suite, `strix-agent` 1.7.0 | Web surface test for admin and site | P2 | Authorized target only | Report with request/response evidence |

### 4.5 Operations, staging, and observability

| Skill | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| self-hosted-service-deployment | 1.4.0, local | Compose and systemd deployment on `myai` | P1 → P5 | Root; Docker; systemd units scoped to `drpargal-*` | Service healthy at its loopback port, survives a restart, and is reachable only through the tunnel |
| cloudflare-ops | registry, no frontmatter version; `cfops.py` | R2, DNS, and tunnel operations | P0 → P5 | Cloudflare token with R2, DNS, and tunnel scope | Every change is read back: bucket list, DNS record, tunnel status |
| credential-custody | 1.0, local | Ingest and rotate secrets | P0 → P5 | Writes `0600` files outside the repository | File mode, `gitleaks` clean, and the value never appears in output |
| deploy-checklist | Anthropic suite, repo `ab4cb1c` | Pre-deployment verification | P1 → P5 | Read-only plus the deploy command | Checklist artifact in the PR with commands and observed results |
| observability-and-instrumentation | registry, no frontmatter version | Logs, metrics, health, and diagnosability | P1 → P5 | Repository write; monitoring timers | `/health/live` stays green with the database stopped; `/health/ready` turns red and recovers |
| incident-response | Anthropic suite, repo `ab4cb1c` | Triage, communication, blameless review | P1 → P5 | Comms and docs; production change only with authorization | Incident record with severity, timeline, contributing factors, and owned actions |
| live-service-remediation | 1.1.0, local | Fix a live service in place | P1 staging → P5 | Root on project units only; rollback named first | Before/after health at the interface the user uses |
| graphify | graphifyy 0.9.103, repo `16218bf` | Code graph: locate, impact, dependents | P1 → P5 | Reads the repository; writes `graphify-out/` | A query returns file and line for a symbol known to exist; `built_at_commit` equals HEAD |
| archify | 3.2.0, `archify.si` | Validated architecture, sequence, and data-flow diagrams | P1 → P5 | Writes HTML artifacts beside their receipt | `archify check` returns `ok: true`; the receipt records the artifact SHA-256 and ADR id |
| subagent-model-routing | 1.0.0, local | Choose a model route per delegated child | P1 → P5 | Spawns subagents; no production write | The child receipt names its route and the parent validates the artifact |

### 4.6 Interfaces

| Skill | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| frontend-ui-engineering | 1.0.0, local | UI quality, accessibility, responsiveness | P1 admin, P3 mobile | Repository write | Accessibility checks pass; screenshots at phone and desktop widths |
| ui-ux-pro-max | pinned commit `6ae86f6`, `POLICY.local.md` | RTL-complete design system and frozen tokens | P1 admin, P3 mobile | Reads policy; writes design docs and UI | Style pick passes `--rtl=full`; tokens are frozen; generator output is void by policy |
| browser-testing-with-devtools | registry, no frontmatter version | Real-browser testing over CDP | P1 admin | Launches Chromium; loopback target | CDP trace plus DOM assertions on the exercised flow |
| dogfood | 1.0.0, local | Exploratory QA of the admin and site | P1 exit | Browser and staging only | Bug report with reproduction, evidence, and severity |

## 5. Capabilities entering after Phase 1

| Skill | Version / source | Purpose | Phase | Permissions | Proof of value |
|---|---|---|---|---|---|
| ffmpeg-hls-aes128 | 0.1.0, local | Package AES-128 HLS at the ADR-0007 ladder | P2 | Writes bounded scratch; uploads to `dpa-media` | 300 segments per rung, correct key URI, VMAF at or above the K2 threshold |
| expo-react-native | 0.1.0, local | Expo Android screens | P3 | Repository write; local Gradle | Screens run on the emulator and a physical device |
| hls-playback | 0.1.0, local | HLS playback in the Expo client | P3 | Network to the media host | Position advances; pause, resume, and seek behave; no playback error |
| android-app-build-signing | 1.0, local | Build and sign the APK | P3, P4 | Reads the keystore on the host; never CI | APK signature verified against `B0:42:…:89:01` |
| android-ui-automation | 0.1.0, local | Drive and capture Android UI | P3 | ADB over the phone bridge | UI dump and screenshot of the exercised screen |
| android-root-operations | 0.2.1, local | Operate a rooted test device | P3, conditional | Root shell on the owner's test phone only | Bridge up and tier audit recorded before any change |
| expo-updates | 0.1.0, local | APK update and version-gate behavior | P4 | Repository write; no OTA JavaScript | The three version-gate cases in spec 0001 pass |
| performance-optimization | registry, no frontmatter version | Measure and improve latency and throughput | P3, P5 | Profiling; read-only production metrics | p95 and p99 before and after, with the load profile named |
| tech-debt | Anthropic suite, repo `ab4cb1c` | Maintain a prioritized debt register | P5, ongoing | None | Register with owner-assigned priority |
| shipping-and-launch | registry, no frontmatter version | Production launch preparation | P5 | Production change: Red, owner-authorized | Launch checklist, rollback proof, and counsel sign-off on legal pages |

## 6. Held but excluded

| Capability | Reason for exclusion |
|---|---|
| `supabase-fastify` | Superseded by ADR-0003; the stack is Postgres and Hono, not Supabase |
| `ci-security-scanning-with-strix` | A public repository with fork PRs cannot receive an LLM key in a workflow. Local Strix review stays; CI keeps CodeQL and Gitleaks until a private runner is authorized |
| `managed-pentesting-with-strix` | Sends repository or target context to an external service; no owner authorization for that destination |
| `application-security-testing` before P5 | Whole-product AppSec requires the product surfaces to exist first |
| `play-integrity-keybox-rotation` | No Google Play or Play Integrity dependency in ADR-0008 |
| `creative/architecture-diagram` | Archify is the single diagram authority; a second format would fork the record |
| `creative/claude-design`, `popular-web-designs`, `design-md` | `ui-ux-pro-max` holds the frozen-token authority; a second design source creates conflicting tokens |
| `humanizer` | Legal and product copy is counsel-reviewed and versioned, not styled |
| `pdf`, `docx`, `xlsx`, `powerpoint`, `microsoft-office` | Legal drafts and specifications are Markdown in this repository; no document deliverable was requested |
| `python-debugpy` | The product runtime is Node.js; no Python service exists |
| `email/*`, `notion`, `airtable`, `box`, `google-workspace`, `teams-meeting-pipeline`, `maps`, `product-price-monitor` | No integration with this project; adding one would be a new dependency decision |
| `xurl`, `gif-search`, `songsee`, `youtube-content`, `ascii-video`, `manim-video`, `p5js`, `baoyu-infographic`, `songwriting-and-ai-music` | Not applicable to the product or its documentation |
| `apple/*`, `obsidian`, `telegram-bot-platform` | Different platform or project |
| `engram-core-sprint-development`, `hindsight-server-operations` | The memory layer is the Hindsight bank; its host operations are not this project's scope |
| `host-reboot-readiness`, `ssh-access-hardening`, `wireguard-tunnel-buildout`, `runtime-decommission` | No host reboot, SSH change, VPN, or decommission is in Phase 1 scope |
| `isolated-python-environments`, `service-architecture-audit`, `freepi-bridge` | No Python service, no adoption decision pending, no generated asset need |
| `standup` | No standup cadence; the owner works through numbered rounds |

## 7. Known gaps

1. **Anthropic suite is 9 of 10 on disk.** The install manifest lists `debug`; no `debug` skill directory exists. It is not installed ad hoc: a gap is recorded here and any install is owner-gated with a pin.
2. **21st.dev CLI is unauthenticated.** `@21st-dev/cli` 1.18.0 and `@21st-dev/magic` 0.2.3 are installed, but no `TWENTYFIRST_TOKEN` is present. The UI path does not depend on it; frozen tokens and hand-authored components are the fallback.
3. **Dynamic security testing needs an authorization per target.** Static Strix review is available now; a dynamic run requires the SOUL L-09 allowlist and an explicit Red authorization for the exact staging target.
4. **Physical-device skills are blocked.** No `adb` device and no phone bridge (`127.0.0.1:2222` absent). This gates the K3 physical leg.
5. **Graphify semantic passes are owner-requested.** The default is `--code-only`; documents, papers, and images are not scanned without an explicit request.
6. **The Hindsight version is recorded, not re-probed.** v1.2.1 comes from the bank host record of 2026-11-19; the MCP surface answered this session, but no version endpoint was queried.

## 8. Change control

- **Add:** a PR to this file naming the capability, version or commit, phase, permission, and proof. Owner approval is required if it adds a service, a listener, a credential scope, a paid dependency, or a protected-path change.
- **Remove:** a PR with the reason and the effect on any increment that referenced it.
- **Upgrade:** a pin change plus a re-run of the proof column and a documented fallback.
- **No silent drift:** a capability used in a session but absent from this table is a documentation defect, not an implied approval.
