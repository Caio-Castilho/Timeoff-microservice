# ReadyOn Time-Off Microservice

NestJS + SQLite microservice that manages time-off requests while keeping HCM as the source of truth.

## Highlights
- local balance snapshot for fast reads;
- local reservations for pending requests;
- HCM validation on request creation;
- HCM revalidation on approval;
- HCM batch sync endpoint;
- idempotent request creation;
- integration tests with a mock HCM.

## Tech Stack
- NestJS
- SQLite (`better-sqlite3`)
- Jest + Supertest

## Architecture Summary
The service uses a **snapshot + reservation + revalidation** model:
1. ReadyOn stores the latest HCM balance snapshot.
2. When an employee creates a request, the service checks:
   - local effective balance;
   - HCM realtime validation.
3. If valid, the request becomes `PENDING_APPROVAL` and a local reservation is created.
4. When a manager approves, the service revalidates against HCM and only then debits HCM.
5. If HCM drifted, the request becomes `FAILED_REVALIDATION`.

## Endpoints
### Get balance
`GET /balances?employeeId=emp-1&locationId=BR-SP&leaveType=VACATION`

### Create request
`POST /time-off-requests`

Required header:
`Idempotency-Key: some-unique-value`

Example body:
```json
{
  "employeeId": "emp-1",
  "locationId": "BR-SP",
  "leaveType": "VACATION",
  "startDate": "2026-05-10",
  "endDate": "2026-05-11",
  "days": 2
}
```

### Approve request
`POST /time-off-requests/:id/approve`

### Reject request
`POST /time-off-requests/:id/reject`

### Ingest HCM batch
`POST /sync/hcm/batch`

## Running locally
```bash
npm install
npm start
```

Environment variables:
- `PORT` default: `3000`
- `DB_PATH` default: `./timeoff.sqlite`
- `HCM_BASE_URL` default: `http://localhost:4010`

## Running tests
```bash
npm test
```

The test suite boots the application against an in-process mock HCM server.

## Important Note
In this execution environment, dependency installation could not be completed because the container is configured with an internal npm registry override. The repository is structured to run normally in a standard local Node environment.

## Project Structure
```text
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
```

## Design Decisions
See `TRD.md` for the full technical requirements document, alternatives considered, and test strategy.
