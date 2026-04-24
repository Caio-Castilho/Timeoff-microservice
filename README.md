# ReadyOn Time-Off Microservice

NestJS + SQLite microservice that manages employee time-off requests while keeping the HCM as the source of truth.

## Highlights

- Local balance snapshot for fast reads
- Local reservations for pending requests
- HCM validation on request creation
- HCM revalidation on approval
- HCM batch sync endpoint
- Idempotent request creation
- Audit trail for request lifecycle events
- Integration tests with a mock HCM

## Tech Stack

- JavaScript
- NestJS
- SQLite
- better-sqlite3
- Jest
- Supertest

## Architecture Summary

The service uses a snapshot + reservation + revalidation model.

ReadyOn stores the latest known HCM balance locally as a snapshot. When an employee creates a time-off request, the service first checks the local effective balance, then validates the request against the HCM realtime API. If both checks pass, the request is stored as `PENDING_APPROVAL` and a local reservation is created.

When a manager approves the request, the service revalidates the request against HCM before applying the final debit. If the HCM balance changed independently, the request is marked as `FAILED_REVALIDATION`. If the approval succeeds, the HCM is debited, the local snapshot is updated, and the reservation is released.

The displayed balance is calculated as:

effectiveAvailableDays = availableDays - reservedDays

This provides fast reads while preserving correctness at approval time.

## Endpoints

### Get Balance

GET /balances?employeeId=emp-1&locationId=BR-SP&leaveType=VACATION

Returns the latest local snapshot, active reservations, and effective available balance.

### Create Time-Off Request

POST /time-off-requests

Required header:

Idempotency-Key: some-unique-value

Example body:

{
  "employeeId": "emp-1",
  "locationId": "BR-SP",
  "leaveType": "VACATION",
  "startDate": "2026-05-10",
  "endDate": "2026-05-11",
  "days": 2
}

Expected behavior:

- Validates local effective balance
- Validates against HCM
- Creates a `PENDING_APPROVAL` request
- Creates a local reservation
- Returns the created request

### Approve Request

POST /time-off-requests/:id/approve

Example body:

{
  "managerId": "mgr-1",
  "comment": "Approved"
}

Expected behavior:

- Revalidates against HCM
- Debits HCM if validation succeeds
- Updates local balance snapshot
- Releases the local reservation
- Marks the request as `APPROVED`

If HCM validation fails, the request is marked as `FAILED_REVALIDATION`.

### Reject Request

POST /time-off-requests/:id/reject

Example body:

{
  "managerId": "mgr-1",
  "comment": "Rejected"
}

Expected behavior:

- Releases the local reservation
- Marks the request as `REJECTED`

### Ingest HCM Batch

POST /sync/hcm/batch

Example body:

{
  "balances": [
    {
      "employeeId": "emp-1",
      "locationId": "BR-SP",
      "leaveType": "VACATION",
      "availableDays": 10
    }
  ]
}

Expected behavior:

- Upserts local balance snapshots
- Returns the number of imported records and sync timestamp

## Running Locally

Install dependencies:

npm install

Start the service:

npm start

By default, the service runs on:

http://localhost:3000

Environment variables:

PORT=3000
DB_PATH=./timeoff.sqlite
HCM_BASE_URL=http://localhost:4010

## Running Tests

Run:

npm test

Expected result:

Test Suites: 1 passed
Tests: 6 passed

The test suite starts the application with an in-process mock HCM server. This means no external HCM service is required to run the automated tests.

## Manual Verification

The most reliable way to verify the project is by running the automated tests:

npm test

A successful run proves the main lifecycle flows:

- Balance sync from HCM
- Request creation
- Idempotency
- Local reservation behavior
- Approval-time HCM revalidation
- HCM debit on approval
- Approval failure when HCM balance changes independently

Manual API calls can also be executed after starting the service with a configured `HCM_BASE_URL`.

## Project Structure

src/
  balances/
  common/
  database/
  sync/
  timeoff/
test/
  helpers/
TRD.md
README.md
package.json
package-lock.json

## Security Notes

Dependencies were audited with `npm audit` and no known vulnerabilities were reported at submission time.

The service does not trust client-side balance calculations. Request creation requires an idempotency key, HCM access is isolated behind a dedicated client, and important lifecycle events are written to an audit log.

For production, HCM batch ingestion should be protected with authentication and request signature verification. Manager approval and rejection endpoints should also enforce authorization checks.

## Design Decisions

See `TRD.md` for the full technical requirements document, alternatives considered, consistency model, and test strategy.