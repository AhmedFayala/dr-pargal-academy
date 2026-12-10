# Runbooks

| Runbook | Purpose | Status |
|---|---|---|
| `cold-start.md` | Recover full project context from files and live checks | Phase 0 |
| `deploy.md` | Deploy a green SHA to production | Phase 1 |
| `rollback.md` | Return to the previous image tag | Phase 1 |
| `restore.md` | Restore a dump into staging and verify | Phase 1 |
| `incident.md` | Declare, contain, communicate, review | Phase 1 |
| `key-rotation.md` | Rotate a video key or a service secret | Phase 1 |
| `transcode-failure.md` | Diagnose a stuck or failed job | Phase 2 |
| `payment-reconciliation.md` | Match provider transactions to orders | Phase 4 |

A runbook names the exact target, the rollback, and the verification command. It is updated in the same PR as the change it describes.
