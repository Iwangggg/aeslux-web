# Safe Operations & Data Protection

Use these procedures whenever a task touches secrets or sensitive data, introduces or changes dependencies, deletes or overwrites data, changes Git history or branches, or causes an external side effect. This is the single source of safety and data-protection procedures.

## Secrets and sensitive data

- Never open, read, or print secret files or values. This includes `.env` files, credentials, private keys, passwords, access tokens, and secret environment values. Do not use commands or logs that expose their contents, including `cat`, `env`, `printenv`, or shell tracing.
- If a task needs a secret, use a redacted value or have the user enter it through the target system's secure mechanism. Never ask them to paste the value into chat, and do not retrieve it from a file or environment.
- For secret detection, use a tool or command only if it guarantees that output contains findings, file locations, and secret categories without the matched values. If redaction cannot be guaranteed, do not run it; report that the category is unverified and provide safe local steps for the user.
- Minimize access to personal data and production data. Use the smallest necessary sample, and redact identifiers and values from chat, terminal output, logs, reports, diffs, and commits.
- If sensitive data appears unexpectedly, stop displaying or copying it, remove it from any draft output, and report the location without repeating the value.

## Destructive and irreversible actions

- Inspect the working tree, exact files or records, and expected scope before changing or deleting anything. Preserve unrelated and uncommitted user work.
- A direct user request authorizes the exact action and target it names. Do not ask for approval again for that scope. If the target is ambiguous, the impact is broader than requested, or the action would affect other data, stop and ask before proceeding.
- Do not run destructive commands beyond the authorized target. Examples include recursive deletion, broad overwrites, `git reset --hard`, `git clean`, force-pushes, deleting unrelated branches, database `DROP` or `TRUNCATE`, and bulk production-data mutations.
- Prefer reversible changes or a recoverable backup when they meet the task. Verify the target and scope immediately before an irreversible operation.
- Before deleting or altering shared symbols, types, or APIs, assess the blast radius and verify callers using knowledge graph tools (`trace_path` inbound) or working-tree inspections to ensure unapproved consumers are not broken.

## External side effects

- Pushes, deployments, publication, messages to other people, and calls that modify external systems require explicit user authorization for that action and target.
- Keep external changes within the authorized scope. If the destination or effect is unclear, pause and ask; do not infer authorization from a general request to implement or review.

## Dependency management and approval

### 1. General principles

1. Do not introduce dependencies without a clear technical justification.
2. Prefer existing project dependencies, framework features, and standard library APIs.
3. Avoid unnecessary, redundant, or overlapping dependencies.
4. Prefer actively maintained packages with established communities and reliable release histories.
5. Do not select packages solely based on AI-generated recommendations.
6. Apply these rules across all programming languages, package managers, and ecosystems.

### 2. Dependency evaluation

Before proposing a new dependency, evaluate:

1. Package identity and official source repository.
2. Technical necessity and intended functionality.
3. Compatibility with the existing project.
4. Maintenance status and release history.
5. Community adoption and ecosystem reputation.
6. Known security vulnerabilities and supply chain risks.
7. License compatibility.
8. Available alternatives and existing dependencies.
9. Direct and transitive dependency impact.

### 3. Security verification

1. Check dependencies using an appropriate security scanner whenever available.
2. Prefer Socket for supported ecosystems.
3. Check known vulnerabilities using ecosystem-specific security audit tools.
4. Review installation hooks, lifecycle scripts, build scripts, and other code execution mechanisms.
5. Reject packages identified as malicious or containing confirmed critical security risks.
6. Do not claim a package is safe if security verification could not be completed.
7. Never bypass security warnings without explicit approval.

### 4. Approval requirements

1. Obtain explicit user approval before adding any new dependency.
2. Approval is required for both production and development dependencies.
3. Present the dependency evaluation before requesting approval.
4. Do not install, update, replace, or remove dependencies without approval when the change introduces a new dependency or materially changes the dependency set.
5. Existing approved dependencies may be reinstalled using the existing lockfile without requesting approval.
6. Do not interpret previous approval as permission for unrelated future dependencies.

### 5. Installation restrictions

1. Never bypass dependency approval procedures.
2. Do not use alternative package managers to circumvent project restrictions.
3. Do not execute unreviewed installation or build scripts.
4. Follow the security controls provided by the project's package manager.
5. Preserve existing lockfiles and dependency version constraints.
6. Do not silently modify dependency manifests or lockfiles.

### 6. Dependency change report

After an approved dependency operation, report:

- Added, removed, updated, or replaced packages.
- Package versions and dependency types.
- Technical justification.
- Security verification results.
- Lockfile and manifest changes.
- Any unresolved warnings or risks.

### 7. Failure handling

If package identity, security status, compatibility, or licensing cannot be adequately verified:

1. Do not proceed silently.
2. Explain what could not be verified.
3. Present the remaining risks.
4. Request explicit user approval before proceeding.

### 8. Scope

These rules apply to all project dependencies, including:

- Runtime dependencies.
- Development dependencies.
- Build tools and plugins.
- Framework extensions.
- CLI tools.
- Transitive dependencies where applicable.

## Reporting

- Do not include secrets or unnecessary sensitive data in responses, logs, findings, diffs, or commit messages.
- Describe a sensitive finding by location and category, and use placeholders for examples and remediation.
- State what could not be safely inspected or verified instead of weakening these rules.
- For dependency changes, include the Dependency Change Report covering all added, removed, updated, or replaced packages, security scan results, and remaining risks.
