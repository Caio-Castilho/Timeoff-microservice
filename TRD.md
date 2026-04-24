# Time-Off Microservice TRD

## 1. Objective
Build a backend microservice that manages the lifecycle of employee time-off requests while preserving balance integrity when the HCM remains the source of truth.

## 2. Scope
This service is responsible for:
- exposing employee- and manager-facing APIs for balances and requests;
- maintaining a local balance snapshot for fast reads;
- ingesting HCM batch balance refreshes;
- validating requests defensively both locally and against HCM;
- preventing duplicate request creation through idempotency;
- preserving an audit trail for future reconciliation and debugging.

Out of scope:
- payroll;
- calendar UI;
- enterprise auth/SSO implementation;
- cross-region deployment details.

## 3. Core Requirements
1. Employees must see near-instant balance feedback.
2. Managers must approve against valid data.
3. HCM is the source of truth and may change balances independently.
4. ReadyOn must accept batch balance refreshes from HCM.
5. The system must be defensive even if HCM validation is imperfect.
6. The service must be robust to duplicates and regressions.

## 4. Main Challenges
### 4.1 Source-of-truth conflict
The HCM can change balances at any time due to anniversary grants, year resets, or external systems.

### 4.2 Race conditions
Two leave requests can be created close together using the same visible balance.

### 4.3 Stale reads
The UI needs fast responses, but the latest HCM value may not yet be reflected locally.

### 4.4 Duplicate submissions
Network retries or user refreshes can create the same request more than once.

### 4.5 Approval-time drift
A request that was valid when created may become invalid by the time the manager approves it.

## 5. Proposed Solution
Use a **hybrid model**:
- a **local snapshot** of HCM balances for fast reads;
- **local reservations** for pending requests;
- **real-time HCM validation** at request creation;
- **revalidation with HCM at approval time** before final debit;
- **batch sync endpoint** to refresh snapshots.

This gives fast UI reads while still respecting HCM truth.

## 6. Domain Model
### Balance snapshot
Represents the latest known HCM balance for a dimension tuple:
- employeeId
- locationId
- leaveType

### Reservation
A local hold associated with a pending request.

### Time-off request
Lifecycle states:
- `PENDING_APPROVAL`
- `APPROVED`
- `REJECTED`
- `FAILED_REVALIDATION`

### Audit event
Append-only event log for important actions and HCM outcomes.

## 7. Consistency Model
### Read path
Displayed effective balance is:

`effectiveAvailable = latestHcmSnapshot - activeLocalReservations`

### Create request path
1. Check local effective balance.
2. Realtime validate with HCM.
3. Persist request as `PENDING_APPROVAL`.
4. Create local reservation.

### Approve request path
1. Revalidate with HCM.
2. If invalid, mark request `FAILED_REVALIDATION` and release reservation.
3. If valid, send final debit to HCM.
4. Mark request `APPROVED` and release reservation.

### Reject request path
1. Mark request `REJECTED`.
2. Release reservation.

## 8. API Design
### `GET /balances`
Query params:
- `employeeId`
- `locationId`
- `leaveType`

Response includes:
- snapshot balance;
- reserved days;
- effective available days.

### `POST /time-off-requests`
Headers:
- `Idempotency-Key`

Body:
- `employeeId`
- `locationId`
- `leaveType`
- `startDate`
- `endDate`
- `days`
- optional `comment`

Creates a `PENDING_APPROVAL` request after local and HCM checks pass.

### `POST /time-off-requests/:id/approve`
Body:
- `managerId`
- optional `comment`

Revalidates against HCM and, on success, debits the HCM.

### `POST /time-off-requests/:id/reject`
Body:
- `managerId`
- optional `comment`

Rejects the request and releases the reservation.

### `POST /sync/hcm/batch`
Body:
- list of balances for full or partial snapshot refresh.

## 9. Data Storage
SQLite tables:
- `balances`
- `time_off_requests`
- `reservations`
- `audit_events`

Why SQLite for this exercise:
- fast local setup;
- deterministic tests;
- simple portable deliverable.

## 10. Idempotency
Request creation requires `Idempotency-Key`.
If the same key is replayed, the service returns the existing request instead of creating a duplicate.

## 11. Defensive Checks
Even if HCM should reject invalid combinations or insufficient balance, the service also:
- checks local effective balance first;
- fails when no local snapshot exists;
- revalidates on approval;
- maintains audit logs.

## 12. Alternatives Considered
### Alternative A: Pure synchronous HCM reads for every operation
Pros:
- strongest freshness.

Cons:
- poor UI latency;
- tighter HCM coupling;
- lower resilience during HCM degradation.

Rejected because it harms employee experience and operational resilience.

### Alternative B: Local-only ledger with periodic sync
Pros:
- very fast;
- simpler runtime behavior.

Cons:
- unsafe because external HCM updates can invalidate local truth.

Rejected because HCM is the official system of record.

### Alternative C: Reserve directly in HCM on request creation
Pros:
- strongest concurrency control.

Cons:
- depends on HCM supporting reservation semantics, which are not guaranteed in the prompt.

Not chosen because the problem statement only guarantees validation and value operations, not native holds.

## 13. Failure Modes and Behavior
- **Missing snapshot**: reject request creation.
- **Local insufficient balance**: reject immediately.
- **HCM validation failure**: reject immediately.
- **HCM drift before approval**: mark `FAILED_REVALIDATION`.
- **Batch sync after independent HCM change**: snapshot updates and effective balance recalculates.
- **Duplicate client retry**: same request returned.

## 14. Security Considerations
- validate and whitelist request payloads;
- require idempotency on mutating request creation;
- store auditable events for incident analysis;
- never trust client-side balance calculations;
- isolate HCM access via a dedicated client.

## 15. Test Strategy
### Integration/e2e tests with mock HCM
Most value is here because the important behavior is orchestration, not isolated helpers.

Coverage targets:
1. create request succeeds when local + HCM checks pass;
2. duplicate idempotency key returns original request;
3. local insufficient balance blocks early;
4. approval debits HCM after revalidation;
5. independent HCM balance change causes approval failure;
6. batch sync updates effective displayed balance.

### Why mock HCM in tests
The core business risk is cross-system consistency. A mock HCM with real behavior is the most important proof that the orchestration is correct.

## 16. Future Improvements
- webhook signature verification for HCM batch ingest;
- outbox/inbox pattern for stronger delivery guarantees;
- approval deadlines and auto-expiry of stale reservations;
- richer dimensions beyond location and leaveType;
- authn/authz with employee/manager scopes;
- reconciliation jobs and dead-letter handling.
