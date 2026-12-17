# Software Design Documents — {Product Name}

> **IMMUTABLE — DO NOT MODIFY THIS FILE.**
>
> Use each section as a structural guide. Write or update content only in the output files listed below.

> **Status:** `{PLANNING / CURRENT}` — choose according to system status and change only with evidence or discussion.

---

# Architecture Plan — {Product Name}

> **Output:** `.agent-knowledge/dynamic/docs/dev/sdd/ARCHITECTURE.md`
> **Purpose:** ISO/IEC/IEEE 42010-aligned Architecture Description covering identification, stakeholders & concerns, viewpoints/views, components, data flow, security, deployment, correspondence, and rationale.

## 0. Architecture Description Identification & Stakeholders (ISO/IEC/IEEE 42010)

### Identification

| Item | Value |
| --- | --- |
| System-of-Interest | `{Product Name}` |
| Version / Date | `{v1.0 / YYYY-MM-DD}` |
| Issuing Organization / Authors | `{team or role}` |
| Project Type | `{Monolith / Fullstack}` |
| Git Location | `{apps/ — single repository} / {backend/ and frontend/ — dual repository}` |

### Stakeholders & Concerns

| Stakeholder | Role / Interest | Architectural Concerns | Addressed By View |
| --- | --- | --- | --- |
| `{End Users}` | System consumers | `{Latency, availability, usability, privacy}` | `{Functional, Security}` |
| `{Developers}` | Builders & maintainers | `{Modularity, testability, maintainability}` | `{Context, Functional, Information}` |
| `{Operators / SRE}` | Deployment & runtime | `{Observability, scalability, resilience, rollback}` | `{Deployment & Infrastructure}` |
| `{Security / Compliance}` | Risk & governance | `{AuthN/AuthZ, data protection, auditability}` | `{Security}` |

### Viewpoint Catalog & View Mapping

| Viewpoint | Conventions / Models Used | Target Document / Section |
| --- | --- | --- |
| Context & Functional | System context diagram, component table, sequence/data flow | `ARCHITECTURE.md` (Sections 1–4) |
| Information / Data | ERD, relational schema, indexing & migration tables | `DATABASE.md` |
| Security | Trust boundaries, AuthN/AuthZ matrices, control tables | `ARCHITECTURE.md` (Section 5), `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md` |
| Deployment & Infrastructure | Topology diagrams, environment & network tables | `ARCHITECTURE.md` (Section 6), `NETWORK-TOPOLOGY.md`, `DEPLOYMENT.md` |

## 1. System Design

### Architecture Pattern

`{Monolith / Modular Monolith / Microservices / Layered Architecture}`

**Rationale:** `{why this pattern was selected}`

### High-Level Diagram

```text
{textual description of system flow — replace with a diagram later if needed}

[Client] → [Nginx] → [Backend PHP/Node/Go] → [DB]
                           ↓
                      [Cache/Redis]
                           ↓
                      [Queue Worker] → [External API]
```

## 2. Component Breakdown

| Component | Type | Responsibility | Technology |
|----------|------|----------------|------------|
| `{API Server}` | Backend | `{description}` | `{technology}` |
| `{Admin Panel}` | Frontend | `{description}` | `{technology}` |
| `{Public Site}` | Frontend | `{description}` | `{technology}` |
| `{Worker}` | Background | `{description}` | `{technology}` |

## 3. Routing & Middleware Strategy

### Monolith (Laravel/Node)

- Route groups per module
- Middleware: auth, role, permission
- Namespace convention

### Fullstack (API + SPA)

- API prefix: `/api/v1`
- Auth: token-based (Sanctum/JWT/Session)
- CORS policy

## 4. Data Flow

```text
{description of how data flows between components}

[Form Submit] → [Validate] → [Controller] → [Service] → [DB]
                                  ↓
                            [Queue Job] → [Notify]
```

## 5. Security Plan

| Area | Strategy |
|------|----------|
| Authentication | `{strategy}` |
| Authorization | `{RBAC / ABAC / custom}` |
| CSRF | `{protection}` |
| XSS | `{output escaping}` |
| SQL Injection | `{ORM / prepared statements}` |
| File Upload | `{validation + storage}` |

## 6. Deployment Architecture

```text
{Environment} → {Server} → {CI/CD} → {Monitoring}
```

| Environment | Server | Domain | Branch |
|------------|--------|--------|--------|
| Local | `{localhost}` | — | `dev/feat` |
| Staging | `{server}` | `{staging.example.com}` | `dev` |
| Production | `{server}` | `{example.com}` | `main` |

## 7. Key Decisions (Architecture Rationale)

| # | Decision | Addressed Concerns | Affected Views | Rationale | ADR |
|---|----------|--------------------|----------------|-----------|-----|
| 1 | `{decision}` | `{concern}` | `{view}` | `{rationale}` | `{ADR path}` |

## 8. View Correspondence & Consistency Rules

| Correspondence Rule | Linked Views / Elements | Verification Method |
| --- | --- | --- |
| Every component in Functional View has a runtime target in Deployment View | `Section 2 (Components)` ↔ `Section 6 / DEPLOYMENT.md` | `{Inspection / CI check}` |
| Every external integration or data store has defined AuthN/AuthZ and security controls | `Section 1 & 4` ↔ `Section 5 / SECURITY.md / DATABASE.md` | `{Security review / ADR check}` |
| Every Stakeholder Concern maps to at least one View and verification check | `Section 0 (Stakeholders)` ↔ `Viewpoint Catalog` | `{Architecture review}` |

---

# Technology Stack — {Product Name}

> **Output:** `.agent-knowledge/dynamic/docs/dev/sdd/TECHNOLOGYSTACK.md`
> **Purpose:** Canonical list of technologies, versions, and their roles in the system.

| Layer | Technology | Version | Role |
|-------|------------|---------|------|
| Backend | `{framework}` | `{version}` | `{role}` |
| Frontend | `{framework}` | `{version}` | `{role}` |
| Database | `{engine}` | `{version}` | `{role}` |
| Cache | `{engine}` | `{version}` | `{role}` |
| Queue | `{engine}` | `{version}` | `{role}` |
| Search | `{engine}` | `{version}` | `{role}` |
| Storage | `{engine}` | `{version}` | `{role}` |
| Web Server | `{engine}` | `{version}` | `{role}` |

---

# Database Plan — {Product Name}

> **Output:** `.agent-knowledge/dynamic/docs/dev/sdd/DATABASE.md`
> **Purpose:** Database blueprint: ERD, schema, relationships, and indexing strategy.

## 1. Database Topology

| Connection | DB Engine | Database Name | Purpose |
|-----------|----------|---------------|---------|
| `{default}` | `{MySQL/PostgreSQL}` | `{database_name}` | Primary data |
| `{connection_2}` | `{engine}` | `{database_name}` | `{purpose}` |

## 2. Table Schemas

### `{table_name}`

| Column | Type | Constraints | Index | Notes |
|--------|------|-------------|-------|-------|
| `id` | `{bigint}` | PK, auto-increment | PRIMARY | |
| `{field}` | `{type}` | `{NOT NULL / nullable}` | `{INDEX / UNIQUE}` | `{notes}` |
| `created_at` | `timestamp` | | | |
| `updated_at` | `timestamp` | | | |
| `deleted_at` | `timestamp` | nullable | | Soft delete (if applicable) |

## 3. Relationships Summary

| Table A | Relation | Table B | Foreign Key |
|---------|----------|---------|-------------|
| `{table_a}` | `{hasMany}` | `{table_b}` | `{table_a}_id` |
| `{table_b}` | `{belongsTo}` | `{table_a}` | `{table_a}_id` |

## 4. Indexing Strategy

| Table | Index | Columns | Type | Reason |
|-------|-------|---------|------|--------|
| `{table}` | `{idx_name}` | `{field1, field2}` | `{BTREE / UNIQUE / FULLTEXT}` | `{rationale}` |

## 5. Migration Plan

| # | Migration | Table | Domain | Notes |
|---|-----------|-------|--------|-------|
| 1 | `create_users_table` | `users` | Core | |
| 2 | `create_{name}_table` | `{name}` | `{module}` | |

## 6. Seed Data

| Seeder | Purpose | Data Source |
|--------|---------|-------------|
| `{RoleSeeder}` | Initial roles | Hardcoded |
| `{AdminSeeder}` | Default admin user | Hardcoded |
