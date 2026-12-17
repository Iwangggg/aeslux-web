# Test Specification {incremental-number}: {Feature or Scope Summary} (ISO/IEC/IEEE 29119-3)

> **DO NOT MODIFY THIS FILE WHEN CREATING A TEST SPECIFICATION.** Copy its structure to `.agent-knowledge/dynamic/docs/dev/tests/TEST-SPEC-{incremental-number}-{summary}.md`, then complete it from the test basis without adopting developer implementation assumptions.

**Status:** `{DRAFT / REVIEWED / EXECUTED / DEPRECATED}`  
**Date:** `{YYYY-MM-DD}`  
**Author:** `{Tester / role}`  
**Related Test Plan:** `{TEST-PLAN path}`  
**Test Basis:** `{PRD.md, SPEC-*, or ARCHITECTURE.md}`

---

## 1. Test Design Specification (Feature Sets & Test Conditions)

Derive observable test conditions from requirements, invariants, and boundary rules.

| Condition ID | Test Basis Ref | Test Condition | Design Technique | Priority |
| --- | --- | --- | --- | --- |
| `{COND-001}` | `{REQ-001}` | `{Valid input produces expected state/output}` | `{Equivalence Partitioning}` | `{High}` |
| `{COND-002}` | `{REQ-001}` | `{Boundary / empty / max payload handling}` | `{Boundary Value Analysis}` | `{High}` |
| `{COND-003}` | `{REQ-002}` | `{Unauthorized or cross-tenant access is rejected}` | `{Adversarial / Security}` | `{Critical}` |

---

## 2. Test Case Specification & Traceability

Every test case must trace back to a Test Condition (`COND-xxx`) and Requirement (`REQ-xxx`), and specify deterministic preconditions, inputs, and expected results.

| TC ID | Title | Traces To | Level | Preconditions | Inputs / Test Data | Expected Results | Automation / Procedure Ref |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `{TC-001}` | `{Create resource with valid payload}` | `{COND-001 / REQ-001}` | `{Integration}` | `{Authenticated member user}` | `{valid JSON payload}` | `{201 Created, persisted record matches payload}` | `{tests/api/resource.test.ts#L10}` |
| `{TC-002}` | `{Reject empty/oversized field}` | `{COND-002 / REQ-001}` | `{Unit}` | `{None}` | `{name: "", len > max}` | `{400 Validation Error, no DB mutation}` | `{tests/unit/validator.test.ts#L25}` |
| `{TC-003}` | `{Block IDOR access by another tenant}` | `{COND-003 / REQ-002}` | `{Security}` | `{User A owns resource R1; User B in Tenant 2}` | `{GET /resources/R1 as User B}` | `{403 Forbidden or 404, no data leaked}` | `{tests/e2e/authz.spec.ts#L40}` |

---

## 3. Test Data & Environment Notes

- **Fixtures / Factories:** `{factory names, seed scripts, mock boundaries}`
- **State Isolation:** `{transaction rollback, fresh temp dir, isolated Orca worktree}`
- **Determinism Constraints:** `{pinned UTC clock, no arbitrary sleep timers}`
