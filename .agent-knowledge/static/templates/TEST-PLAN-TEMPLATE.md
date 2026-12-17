# Test Plan: {Project or Feature Scope} (ISO/IEC/IEEE 29119-3)

> **DO NOT MODIFY THIS FILE WHEN CREATING A TEST PLAN.** Copy its structure to `.agent-knowledge/dynamic/docs/dev/tests/TEST-PLAN.md` (or `TEST-PLAN-{scope}.md`), then complete it with verified project context.

**Status:** `{DRAFT / APPROVED / ACTIVE / ARCHIVED}`  
**Version / Date:** `{v1.0 / YYYY-MM-DD}`  
**Owner:** `{role or team}`  
**Test Basis:** `{PRD.md, SPEC-*.md, ARCHITECTURE.md, or ADR-*.md}`

---

## 1. Context and Scope

### Test Items

- `{module, service, API endpoint, or UI flow under test}`

### Features to Be Tested (In Scope)

| ID | Feature / Requirement | Risk Level | Target Test Levels |
| --- | --- | --- | --- |
| `{REQ-001}` | `{feature or contract}` | `{High / Medium / Low}` | `{Unit / Integration / E2E / Security}` |

### Features Not to Be Tested (Out of Scope)

- `{excluded feature and rationale}`

---

## 2. Test Strategy and Levels

| Test Level | Tier | Scope & Approach | Tooling / Runner |
| --- | --- | --- | --- |
| Unit | Tier 1 (Primary Session) | Isolated domain logic, boundary values, fast deterministic mocks | `{vitest / pytest / go test}` |
| Integration | Tier 1 / Tier 2 | Component/DB/API contract interactions | `{testcontainers / supertest}` |
| End-to-End (E2E) | Tier 2 (Isolated Orca) | Critical user journeys, stateful browser or multi-service flows | `{playwright / cypress}` |
| Security & Adversarial | Tier 2 (Isolated Orca) | AuthN/AuthZ boundaries, IDOR, injection payloads, concurrency/fuzzing | `{tester.md adversarial suite}` |

---

## 3. Entry, Exit, and Suspension Criteria

### Entry Criteria

- [ ] Test basis (`PRD.md` / `SPEC-*`) is approved or clearly specified.
- [ ] Target build/branch passes Tier 1 static checks, linters, and existing unit tests.
- [ ] Test environment and seed/fixture data are ready.

### Exit Criteria

- [ ] 100% of planned `High` risk test cases executed and passing.
- [ ] No open `Critical` or `High` severity defects.
- [ ] Test integrity verified (`git diff --stat -- tests/` shows no weakened assertions).
- [ ] Test Completion Report (`reports/tests/`) is recorded.

### Suspension and Resumption Criteria

- **Suspend testing if:** `{build fails to start, environment is corrupted, or blocking Critical defect prevents further execution}`.
- **Resume testing when:** `{blocking defect is resolved and smoke check passes}`.

---

## 4. Test Environment and Test Data Requirements

- **Environment:** `{local / isolated Orca worktree / staging; OS, runtime versions, services}`
- **Test Data Strategy:** `{factories, isolated DB transactions, anonymized fixtures, clock/timezone pinning (UTC)}`
- **Safety Guardrails:** Comply with `.agent-knowledge/static/rules/SAFE-OPERATIONS.md` (never target production databases or live external APIs).

---

## 5. Risks, Deliverables, and Responsibilities

### Test Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| `{flaky async timing or shared DB state}` | `{false negatives / unreliable CI}` | `{isolated worktree/DB per test, auto-waiting, no arbitrary sleeps}` |

### Deliverables

- Test Specification: `.agent-knowledge/dynamic/docs/dev/tests/TEST-SPEC-{incremental-number}-{summary}.md`
- Test Completion & Incident Report: `.agent-knowledge/dynamic/reports/tests/{incremental-number}-test-report-{summary}.md`

### Responsibilities

- **Primary Session:** Tier 1 unit/regression execution and production defect fixes.
- **Isolated Orca Session (`tester.md`):** Tier 2 black-box spec-driven test authoring, adversarial fuzzing, stateful E2E, and independent audit.
