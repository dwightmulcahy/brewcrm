# Repository template alignment

Baseline: BrewCRM v0.3.1 / `56a64b4`; repo-template default branch inspected on 2026-12-10. Shared files were compared by Git blob SHA, not only filename.

| Area | Findings | Decision |
|---|---|---|
| Editor and ownership | `.editorconfig` and CODEOWNERS identical | Retain |
| Dependencies | Dependabot configuration identical | Retain; keep PocketBase upgrade tracking in #42 |
| CI | Reusable Node, Python, Docker smoke and publish workflows identical; top-level CI differs | Retain real PocketBase E2E and coverage jobs; extend image tests in #43 |
| Release | Docker publish, release validation and release-note actions plus generation scripts identical; top-level release differs | Preserve offline ZIP/checksums and versioned images |
| Docker/QNAP | Dockerfile and Compose differ | Keep PocketBase-specific entrypoint, non-root execution and hardening; admin/secret changes in #40/#41 |
| Security | Policy is repository-specific; pinned actions/image and Trivy gate already tested | Keep; enforce additional controls in #40/#41 |
| Logging | BrewCRM provides structured request and integration logs | Retain hotpot/logwatch contract |
| UI | Template serves Node `src/`; BrewCRM serves `pb_public/` from PocketBase | Do not copy template server or placeholder UI; retain existing shared What's New experience |
| Tests | Python configuration and release/build helpers aligned; application tests differ | Keep real application tests and expand in #43 |
| Agent workflow | Conventional Commits, PR-only changes and green CI already documented | Add explicit coverage/rollback review to PR checklist |

The comparison is not a claim that all differing source files are functionally equivalent. Stack-specific differences are intentional unless a subsequent issue identifies a defect.
