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


## A05 — Administrative trips contract regression (issue #20)

Administrative baseline: develop `d7931a98` (PR #16 integrated).
Backend contract baseline: A04, `a4533584` (RodandoConfort/rodando-backend#88).
The earlier counts and dependency notes above are historical; A05 uses the
aligned Angular lockfile from develop. No dependency, CI or backend changes.

| Block | Coverage and protection | Evidence |
| --- | --- | --- |
| A05.1 | GET list/detail/events; combined filters, trimmed `q`, explicit boolean strings, pagination metadata, five POST routes, zero-valued completion inputs, typed message receipt | `admin-trips-http.service.spec.ts` |
| A05.2 | Complete source/target matrix with and without driver; dedicated cancel, retry and no-driver actions; confirmation and busy guards; audited payloads | `admin-trip-actions-panel.spec.ts` |
| A05.3 | Authorized `hello` readiness; disconnect/error/reconnect; token rotation, room switching, repeated joins, subscription teardown and event bursts | `admin-realtime.service.spec.ts`, `admin-trips.store.spec.ts` |
| A05.4 | Latest query/detail/timeline wins, overlapping commands suppressed, stale responses ignored, guard-level 401 refresh/failure, 403/409 without replay, 409 snapshot reconciliation | `admin-trips-http.service.spec.ts`, `admin-trips.store.spec.ts` |
| A05.5 | All recipient combinations, trimmed nonblank text, length limits, historical trip messaging, missing participants, busy guards, receipt without delivery claim | `admin-trip-actions-panel.spec.ts`, `admin-trips-http.service.spec.ts`, `admin-trips.store.spec.ts` |
| A05.6 | Contract notes, test matrix, evidence and remaining live validation | This document |

### A04 contract reconciliation

- Active trips: pending, assigning, accepted, arriving, in progress. Explicit
  status and active/stuck filters intersect on the server; the monitor clears
  active-only when a specific status is selected. False or omitted booleans
  do not activate the filter. Pagination and totals remain server-owned.
- The generic override UI enables assigning from pending/no-drivers without a
  driver, arriving from accepted with a driver, in progress from accepted or
  arriving with a driver, and completed from in progress with a driver.
  Repeating matching while assigning uses its dedicated retry command.
  Cancellation and no-drivers use their existing dedicated endpoints.
- The UI keeps its existing minimum three-character reason/message rule
  (stricter than the backend's nonblank constraint). Completion inputs are
  optional, finite and nonnegative. Expected fare is not an arbitrary price
  override; the backend calculates the canonical fare and may reject a mismatch
  with 409. Cancellation and settlement are exclusively backend operations.
- Messages require the selected participant(s). A04 does not forbid messages
  on terminal trips, so availability of the recipients, not lifecycle state,
  determines messaging eligibility. HTTP success confirms dispatch registration,
  not device receipt or read status.
- The admin Socket.IO namespace becomes ready only after server `hello`.
  Retain the watched room across token refresh, avoid duplicate joins, and
  reload authoritative HTTP snapshots on reconnect. A bounded 50 ms event
  burst window coalesces refreshes without dropping lifecycle changes, using
  the watched trip at execution time. Periodic list fallback remains unchanged.
- 401 is handled by the existing auth interceptor (one refresh/replay after
  guard rejection, or redirect on refresh failure). The trip store never
  automatically replays a failed command; 403 remains rejected, 409 refreshes
  list and the current matching detail/timeline for operator review.

### Validation — 2026-12-18

- Aligned lockfile installed with `npm ci --ignore-scripts --no-fund --no-audit`
  in the isolated Linux environment; no manifest changes.
- `npm run typecheck:test`: PASS.
- `npm run lint`: PASS, zero lint errors.
- `npm run build`: PASS; existing initial bundle budget and Leaflet CommonJS
  warnings remain.
- `npm run test:ci`: **138/138 PASS**, Chromium Headless 158, including 20
  additional regression tests compared with the 118-test baseline. Chromium
  was provided externally to the project; no browser dependency was added.
- Global instrumented coverage: statements 54.06%, branches 45.42%,
  functions 37.21%, lines 53.80%. This is not full-source coverage.
- Changed TypeScript files checked with the project's Prettier.

No live API, database writes, real WebSocket server, passenger/driver delivery
acknowledgements, or deployment were exercised. These tests cover client
bindings and HTTP responses with deterministic doubles; real cross-client
trip lifecycle and DEV acceptance remain separate verification. Keep #14 open
for broader regression gaps. No production integration is authorized by this
evidence alone.

## A06 — DEV administrative actions recovery

- Root cause verified in Neon: administrative audit labels missing in PostgreSQL;
  backend migration must be applied before cloud acceptance.
- UI shows only permitted correction targets, with no preselected target;
  cancellation and driver search have separate controls and an explicit required
  reason. Completion measurements are shown only for a valid completion target.
- Message recipients reflect actual participants; both is enabled only when
  both exist. The HTTP acknowledgement is not proof of device receipt.
- Structured browser console traces: `[admin-trip]` action, trip ID, outcome
  and HTTP status only; message text, notes and authentication data excluded.
- Regression: existing transition/recipient matrix plus arriving-state component
  rendering, cancellation reason and hidden completion metrics.
- DEV acceptance after backend migration: request/accept a test trip; inspect
  correct state, cancel with reason, perform valid exceptional progression,
  and send to passenger, conductor and both; inspect device push and notification
  history, admin timeline and diagnostic logs. Do not retry a failed mutation
  automatically. No mobile, CI or dependency change.

## A06 follow-up — themed administrative confirmations (#24)

- Operational message acknowledgement uses existing surface, text and primary
  tokens (neutral surface, red accent); it is still an HTTP acknowledgement
  rather than device delivery confirmation. Errors retain separate alert semantics.
- Cancellation, exceptional correction and no-drivers now use the shared
  Angular Material confirmation dialog; native browser prompts are removed.
  The dialog uses scoped Rodando tokens for light/dark themes, defaults focus
  to the safe return action and treats Escape/backdrop as dismissal.
- Confirmation is asynchronous: only explicit acceptance may emit the
  existing payload. Duplicate dialogs, changed trip identity/status/driver,
  changed payload, pending HTTP actions and component destruction are guarded.
- Regression coverage: confirm/decline/dismiss, all three lifecycle actions,
  duplicate dialog prevention, stale realtime state, changed reason, busy
  state, destroyed component and accessible acknowledgement; Material dialog
  harness checks title/content and both button results.
- Validation: typecheck, lint and production build passed in the isolated
  environment. Existing initial bundle budget and Leaflet CommonJS warnings
  remain. Karma compiled but could not launch Chromium because the executable
  was unavailable; local browser regression and DEV visual acceptance remain
  pending. No API, database, dependencies, CI or mobile changes.
