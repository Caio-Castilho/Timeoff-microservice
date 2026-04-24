# Time-Off Microservice TRD

## 1. Objective

Build a backend microservice that manages the lifecycle of employee time-off requests while preserving balance integrity when the HCM remains the source of truth.

## 2. Product Context

ReadyOn is the primary interface employees use to request time off. However, the HCM system remains the official source of truth for employment data and balances.

The main challenge is that ReadyOn is not the only system that can affect balances. HCM balances may change due to anniversary grants, year resets, manual corrections, or updates from other systems.

The service must provide fast user feedback while remaining defensive against stale local data and independent HCM changes.

## 3. Scope

This service is responsible for:

- Exposing APIs for balances and time-off requests
- Maintaining a local balance snapshot for fast reads
- Ingesting HCM batch balance refreshes
- Validating requests locally and against HCM
- Revalidating requests before approval
- Preventing duplicate request creation through idempotency
- Preserving an audit trail for reconciliation and debugging

Out of scope:

- Payroll
- Calendar UI
- Enterprise SSO implementation
- Multi-region deployment
- Notification delivery
- Production-grade authorization

## 4. Core Requirements

1. Employees must see near-instant balance feedback.
2. Managers must approve requests against valid data.
3. HCM is the source of truth.
4. HCM may change balances independently from ReadyOn.
5. ReadyOn must support HCM batch balance refreshes.
6. ReadyOn must use HCM realtime APIs for validation and final debit.
7. ReadyOn must be defensive even if HCM validation is not always guaranteed.
8. Duplicate request submissions must not create duplicate requests.
9. The system must be testable with a mock HCM.

## 5. Main Challenges

### 5.1 Source-of-Truth Conflict

The HCM can change balances at any time due to external systems, anniversary bonuses, manual corrections, or yearly refreshes.

### 5.2 Race Conditions

Two requests can be created close together using the same visible balance. Without local reservations, the system can overbook pending time off.

### 5.3 Stale Reads

The UI needs fast responses, but the latest HCM value may not yet be reflected locally.

### 5.4 Duplicate Submissions

Network retries, browser refreshes, or client-side retry logic can submit the same request more than once.

### 5.5 Approval-Time Drift

A request that was valid when created may become invalid before a manager approves it.

### 5.6 HCM Reliability Assumptions

The prompt says HCM can return errors for invalid dimensions or insufficient balance, but this may not always be guaranteed. ReadyOn should not blindly trust a single external validation.

## 6. Proposed Solution

Use a hybrid consistency model:

- Local snapshot of HCM balances for fast reads
- Local reservations for pending requests
- Realtime HCM validation when creating a request
- HCM revalidation before manager approval
- Final HCM debit only after approval-time validation passes
- Local snapshot update after successful HCM debit
- Batch sync endpoint for HCM refreshes

This approach avoids strict consistency on every read while enforcing correctness at the critical approval point.

## 7. Domain Model

### 7.1 Balance Snapshot

Represents the latest known HCM balance for a dimension tuple:

- employeeId
- locationId
- leaveType

Main fields:

- availableDays
- hcmVersion
- lastSyncedAt

### 7.2 Reservation

Represents a local hold associated with a pending request.

Main fields:

- requestId
- employeeId
- locationId
- leaveType
- days
- active

### 7.3 Time-Off Request

Represents the employee request lifecycle.

States:

- PENDING_APPROVAL
- APPROVED
- REJECTED
- FAILED_REVALIDATION

Main fields:

- id
- employeeId
- locationId
- leaveType
- startDate
- endDate
- days
- status
- managerId
- comment
- hcmTransactionId
- idempotencyKey

### 7.4 Audit Event

Append-only event log for important actions and HCM outcomes.

Main fields:

- requestId
- eventType
- payloadJson
- createdAt

## 8. Consistency Model

### 8.1 Read Path

Displayed effective balance is calculated as:

effectiveAvailableDays = latestHcmSnapshot.availableDays - activeLocalReservations

This gives employees fast feedback while accounting for pending requests already created in ReadyOn.

### 8.2 Create Request Path

1. Require Idempotency-Key.
2. Return existing request if the idempotency key was already used.
3. Load local balance snapshot.
4. Calculate effective available balance.
5. Reject if local effective balance is insufficient.
6. Validate the request against HCM.
7. Reject if HCM validation fails.
8. Create request as PENDING_APPROVAL.
9. Create local reservation.
10. Write audit event.

### 8.3 Approve Request Path

1. Load existing request.
2. Reject if request is not PENDING_APPROVAL.
3. Revalidate balance with HCM.
4. If HCM validation fails, mark request FAILED_REVALIDATION and release reservation.
5. If HCM validation succeeds, send final debit to HCM.
6. Update local balance snapshot after successful HCM debit.
7. Release reservation.
8. Mark request APPROVED.
9. Store HCM transaction id.
10. Write audit event.

### 8.4 Reject Request Path

1. Load existing request.
2. Reject if request is not PENDING_APPROVAL.
3. Mark request REJECTED.
4. Release reservation.
5. Write audit event.

### 8.5 Batch Sync Path

1. Receive list of balances from HCM.
2. Upsert local snapshots by employee, location, and leave type.
3. Preserve the ability to recalculate effective balances using active reservations.

## 9. API Design

### 9.1 Get Balance

GET /balances

Query params:

- employeeId
- locationId
- leaveType

Example response:

{
  "employeeId": "emp-1",
  "locationId": "BR-SP",
  "leaveType": "VACATION",
  "availableDays": 10,
  "reservedDays": 2,
  "effectiveAvailableDays": 8,
  "hcmVersion": null,
  "lastSyncedAt": "2026-04-24T22:27:26.977Z"
}

### 9.2 Create Request

POST /time-off-requests

Headers:

Idempotency-Key: demo-001

Example body:

{
  "employeeId": "emp-1",
  "locationId": "BR-SP",
  "leaveType": "VACATION",
  "startDate": "2026-05-10",
  "endDate": "2026-05-11",
  "days": 2,
  "comment": "Family trip"
}

### 9.3 Approve Request

POST /time-off-requests/:id/approve

Example body:

{
  "managerId": "mgr-1",
  "comment": "Approved"
}

### 9.4 Reject Request

POST /time-off-requests/:id/reject

Example body:

{
  "managerId": "mgr-1",
  "comment": "Rejected"
}

### 9.5 Ingest HCM Batch

POST /sync/hcm/batch

Example body:

{
  "balances": [
    {
      "employeeId": "emp-1",
      "locationId": "BR-SP",
      "leaveType": "VACATION",
      "availableDays": 10,
      "hcmVersion": "v1"
    }
  ]
}

## 10. Data Storage

SQLite tables:

- balances
- time_off_requests
- reservations
- audit_events

SQLite is used for this exercise because it provides:

- Fast local setup
- Deterministic tests
- Portable deliverable
- Low operational overhead for a take-home assessment

In production, the same model would map cleanly to PostgreSQL.

## 11. Idempotency

Request creation requires an Idempotency-Key.

If the same key is replayed, the service returns the existing request instead of creating a duplicate.

This protects against:

- Client retries
- Browser refreshes
- Network timeouts
- Double-click submissions

## 12. Defensive Checks

The service does not trust client-side balance calculations.

Checks performed:

- Reject missing idempotency key
- Reject missing local balance snapshot
- Reject insufficient local effective balance
- Validate with HCM on request creation
- Revalidate with HCM on approval
- Reject non-pending approval or rejection attempts
- Preserve audit events for important lifecycle transitions

## 13. Alternatives Considered

### 13.1 Alternative A: Pure Synchronous HCM Reads for Every Operation

Pros:

- Strongest freshness
- Less local state

Cons:

- Poor UI latency
- Tight HCM coupling
- Lower resilience during HCM degradation
- More HCM traffic

Decision:

Rejected because it harms employee experience and increases dependency on HCM availability for every read.

### 13.2 Alternative B: Local-Only Ledger with Periodic Sync

Pros:

- Very fast
- Simple runtime behavior
- Less external dependency during request creation

Cons:

- Unsafe when HCM changes independently
- Can approve requests using stale data
- Does not sufficiently respect HCM as source of truth

Decision:

Rejected because HCM is the official system of record.

### 13.3 Alternative C: Reserve Directly in HCM on Request Creation

Pros:

- Strong concurrency control
- HCM owns the hold semantics

Cons:

- Depends on HCM supporting reservation semantics
- The prompt only guarantees validation and value operations
- Different HCMs may not support holds consistently

Decision:

Not chosen because the problem statement does not guarantee native HCM reservations.

### 13.4 Chosen Approach: Local Reservations with Approval-Time Revalidation

Pros:

- Fast reads
- Good user experience
- Prevents ReadyOn-side overbooking
- Respects HCM at approval time
- Works even if HCM has no reservation API

Cons:

- Request creation is not a final guarantee
- Approval can fail if HCM drifted
- Requires clear request status handling

Decision:

Chosen because it best balances responsiveness, correctness, and HCM integration constraints.

## 14. Failure Modes and Behavior

### 14.1 Missing Snapshot

Behavior:

- Reject request creation with not found response.

Reason:

- ReadyOn cannot safely evaluate local effective balance.

### 14.2 Local Insufficient Balance

Behavior:

- Reject before calling HCM.

Reason:

- Saves unnecessary HCM calls and prevents obvious overbooking.

### 14.3 HCM Validation Failure on Creation

Behavior:

- Reject request creation.

Reason:

- HCM rejected the dimension tuple or balance.

### 14.4 HCM Drift Before Approval

Behavior:

- Mark request as FAILED_REVALIDATION.
- Release local reservation.

Reason:

- Request was no longer valid at approval time.

### 14.5 Successful Approval

Behavior:

- Debit HCM.
- Update local snapshot.
- Release reservation.
- Mark request APPROVED.

Reason:

- Keeps the displayed balance consistent after the final HCM debit.

### 14.6 Duplicate Client Retry

Behavior:

- Return the existing request for the same idempotency key.

Reason:

- Prevent duplicate pending requests.

## 15. Security Considerations

- Do not trust client-side balance calculations.
- Require idempotency for mutating request creation.
- Isolate HCM communication behind a dedicated client.
- Store auditable events for incident analysis.
- Validate request payloads before applying state changes.
- Avoid exposing internal database details in API responses.
- Use dependency auditing as part of the development workflow.
- In production, protect HCM batch ingestion with authentication and signature verification.
- In production, enforce authorization so only managers can approve or reject requests.

## 16. Test Strategy

The test suite focuses on integration and end-to-end behavior because the main risk is orchestration across ReadyOn state and HCM state.

### 16.1 Test Cases

1. Create request succeeds when local and HCM balances are valid.
2. Duplicate idempotency key returns the original request.
3. Local insufficient balance blocks request before HCM finalization.
4. Approval debits HCM after revalidation.
5. Independent HCM balance change causes approval failure.
6. Batch sync updates effective displayed balance.

### 16.2 Why Mock HCM

The core business risk is cross-system consistency. A mock HCM with basic validation and debit behavior proves that the service handles external state changes, approval-time drift, and integration failures.

### 16.3 Coverage

The automated test suite covers the primary lifecycle flows and reports coverage through Jest.

Expected command:

npm test

Expected result:

Test Suites: 1 passed
Tests: 6 passed

## 17. Future Improvements

- Webhook signature verification for HCM batch ingest
- Outbox/inbox pattern for stronger delivery guarantees
- Approval deadlines and auto-expiry of stale reservations
- Richer dimensions beyond location and leave type
- Employee and manager authorization scopes
- Reconciliation jobs between ReadyOn and HCM
- Dead-letter handling for failed HCM operations
- Structured logging and request correlation IDs
- OpenAPI documentation
- PostgreSQL migration for production deployment
- Optimistic concurrency controls around balance updates