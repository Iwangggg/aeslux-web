# Test Completion & Incident Report {incremental-number}: {Scope Summary} (ISO/IEC/IEEE 29119-3)

> **DO NOT MODIFY THIS FILE WHEN CREATING A TEST REPORT.** Copy its structure to `.agent-knowledge/dynamic/reports/tests/{incremental-number}-test-report-{summary}.md`, then complete it using actual observed execution results. Never mark a test as passed without running it.

**Status:** `{PASS / PASS WITH RESERVATIONS / FAIL / BLOCKED}`  
**Date:** `{YYYY-MM-DD}`  
**Tester / Session:** `{Primary Session / Isolated Orca Session (tester.md)}`  
**Test Plan Ref:** `{TEST-PLAN path or None}`  
**Test Spec Ref:** `{TEST-SPEC path or None}`  
**Target Branch / Commit:** `{branch @ short-sha}`

---

## 1. Summary of Testing Performed

{Concise summary of what was tested, test environment used, and scope covered.}

### Deviations from Test Plan

- `{Any skipped cases, scope changes, or environment differences — or "None"}`

---

## 2. Test Execution Log & Results

Record exact commands, scope, and observed counts (do not extrapolate or alter numbers).

| Suite / Command | Scope | Passed | Failed | Skipped | Duration | Result |
| --- | --- | --- | --- | --- | --- | --- |
| `{npm test -- tests/unit}` | `{Unit}` | `{0}` | `{0}` | `{0}` | `{0s}` | `{Pass / Fail}` |
| `{npx playwright test}` | `{E2E}` | `{0}` | `{0}` | `{0}` | `{0s}` | `{Pass / Fail}` |

### Test Integrity Check

- `git diff --stat -- tests/`: `{Clean (no existing assertions weakened) / Modified (explain authorization)}`

---

## 3. Incident / Defect Report Log

Record all failures, anomalies, or edge-case defects discovered during execution. Write `None` if all executed cases passed cleanly.

| Defect ID | Related TC / Req | Severity | Summary | Steps to Reproduce | Expected vs Actual | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `{DEF-001}` | `{TC-003 / REQ-002}` | `{High}` | `{concise defect description}` | `{1. ... 2. ...}` | `{Expected 403, got 200}` | `{Open / Fixed / Verified}` |

---

## 4. Residual Risks and Sign-Off Recommendation

- **Unverified / Residual Risks:** `{any untested paths, mocked external services, or environment constraints — or "None"}`
- **Recommendation:** `{Approve for merge / Block pending DEF-001 fix}`
