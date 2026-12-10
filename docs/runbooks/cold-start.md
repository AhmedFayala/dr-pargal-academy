# Cold Start

Purpose: a fresh session with no conversation history must recover the project state from files and live checks.

## Procedure

1. Read `AGENTS.md`.
2. Read `docs/STATE.md`.
3. Read `docs/adr/README.md` and the ADRs relevant to the current phase.
4. Run `bash scripts/verify-state.sh`.
5. Recall the latest facts from the `hermes-myai` memory bank tagged `project:dr-pargal-academy`.
6. Produce a 10-line situation report:
   1. Current phase.
   2. Deployed SHA (or “none”).
   3. Service health (or “no production service”).
   4. Applied migration count.
   5. Open decisions.
   6. Last backup age.
   7. Known issues.
   8. Next action.
   9. Signing-key fingerprint.
   10. Storage bucket / media path.

## Drill

Quarterly, a fresh session answers the 10 questions using only the repository, the bank, and live read-only checks. Pass = 10/10 with evidence. Record the receipt in `docs/verification/cold-start-YYYY-QN.md`.

## Failure

If a fact fails verification, report the conflict; do not act on it. If STATE and the live system disagree, the live system wins and STATE is corrected in the same session.
