# Living Documentation Index

Use this index to select only the project documents relevant to the task. Treat existing project evidence as authoritative and leave unknowns explicit.

| Document | Use for |
| --- | --- |
| `dev/PRD.md` | Product vision, users, scope, features, user stories, and acceptance criteria. |
| `dev/sdd/ARCHITECTURE.md` | System boundaries, architecture, components, integrations, security, deployment, and decisions. |
| `dev/sdd/TECHNOLOGYSTACK.md` | Technology choices, versions, and roles. |
| `dev/sdd/DATABASE.md` | Database topology, schema, relations, indexes, migrations, and seed data. |
| `dev/sdd/AUTHENTICATION.md`    | Human and service identities, sessions, tokens, and credential lifecycle.                         |
| `dev/sdd/AUTHORIZATION.md`     | Production-only RBAC, resource scope, integration permissions, and API enforcement.               |
| `dev/sdd/SECURITY.md`          | Security baseline, secret handling, audit, monitoring, and privileged access.                      |
| `prod/NETWORK-TOPOLOGY.md` | Production network topology, exposure, routing, ports, firewall, DNS, TLS, and monitoring. |
| `prod/DEPLOYMENT.md` | Deployment strategy, procedures, rollback, environment management, and operational monitoring. |
| `notes/ADR-{incremental-number}-{adr-summary}.md` | A durable architectural decision, its context, and its consequences (linked to ISO 42010 concerns/views). |
| `dev/tests/TEST-PLAN.md` | ISO/IEC/IEEE 29119-3 project/feature test plan: scope, strategy, entry/exit criteria, environment, and risks. |
| `dev/tests/TEST-SPEC-{incremental-number}-{summary}.md` | ISO/IEC/IEEE 29119-3 test design & test case specification with `REQ-xxx` ↔ `TC-xxx` traceability. |
| `../reports/tests/{incremental-number}-test-report-{summary}.md` | ISO/IEC/IEEE 29119-3 test completion report, execution counts, and incident/defect log. |

For substantial multi-stage implementation work, use `../workflows/{incremental-number}-{workflow-summary}.md` as the staged execution plan. Create documents from their corresponding templates in `../../static/templates/` and retain the requested numeric prefix.

Update or retire only the document sections affected by a material feature, change, or removal.
