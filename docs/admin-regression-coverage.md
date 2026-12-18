# Administrative regression coverage — issue #14

Baseline: admin develop `f9aeb9c8`; backend develop `67d98991`.
Scope: test doubles only; no real HTTP mutations, database or deployments.
Feature actions and realtime corrections are isolated in PR #16 / issue #15.

## Test coverage increment

| Store | New regression focus |
|---|---|
| Auth | Shared refresh, session snapshot, refresh rejection |
| Admin shell | Desktop/mobile independence, theme |
| Cash collection points | Pagination, error/recovery, stale request, debounced search |
| Dashboard | Report query fan-out, data quality, error |
| Driver wallet | Read, movement query, duplicate topup, rejection |
| Drivers | Approval filter, pagination, HTTP rejection/retry; existing onboarding tests retained |
| Vehicle categories | Pagination, error/recovery, stale requests, search |
| Vehicle types | Pagination, error/recovery, stale requests, search |
| Vehicle service classes | Pagination, error/recovery, stale requests, search |
| Vehicles | Pagination, error/recovery, stale requests, search |
| Cities | Pagination, error/recovery, stale requests, search |
| Zones | Pagination, error/recovery, stale requests, search |
| Reports | Vehicle report success, error/recovery |
| Price policies | Pagination, error/recovery, stale requests, search |
| System settings | Pagination, error/recovery, stale requests, search |
| Users | Pagination, error/recovery, stale requests, search |
| Trips | Covered separately by PR #16 (13 tests) |

The generated root App placeholder test was stale: assert the actual router outlet, not
the removed Angular scaffold heading. Existing functional tests are retained.

This is **initial regression coverage for every store across two PRs**, not complete
coverage of every action. Remaining: CRUD mutations and conflicts per catalog,
all report families, auth/role HTTP integration, realtime transport integration,
wallet block/unblock, E2E route/UI and full live trip lifecycle.
Keep issue #14 open until those gaps and the global quality gate are resolved.

## Commands and evidence

- `npm run typecheck:test`: test TypeScript compile.
- `npm run test:ci`: non-interactive Jasmine/Karma with coverage.
- `npm run verify`: consolidated strict gate (typecheck, lint, build, tests).
- `npm ci` on baseline fails ERESOLVE: Angular animations 20.3.25 conflicts with core 20.3.19.
  For isolated diagnostics, `npm ci --legacy-peer-deps` was used without changing dependency manifests or lockfile.
  Dependency alignment remains a release gate, not a suggested permanent bypass.
- This branch: **105/105** tests passed on Chromium Headless 158; 48.36% statements,
  39.61% branches, 29% functions, 48.23% lines for instrumented files.
  The metric is not full-source coverage: the imported module set grew compared to PR #16.
- Baseline global lint has 19 errors, including two in trips fixed by PR #16.
  They must be resolved before merging; this test-only increment does not change production behavior.
- Integration with PR #16 and DEV acceptance pending. No production deploy.

