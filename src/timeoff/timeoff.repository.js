const { Inject, Injectable } = require('@nestjs/common');
const { __decorate, __param } = require('../common/decorators');
const { DB_TOKEN } = require('../common/constants');

let TimeOffRepository = class TimeOffRepository {
  constructor(db) {
    this.db = db;
  }

  findById(id) {
    return this.db.prepare(`
      SELECT id, employee_id as employeeId, location_id as locationId, leave_type as leaveType,
             start_date as startDate, end_date as endDate, days, status, manager_id as managerId,
             comment, hcm_transaction_id as hcmTransactionId, idempotency_key as idempotencyKey,
             created_at as createdAt, updated_at as updatedAt
      FROM time_off_requests WHERE id = ?
    `).get(id);
  }

  findByIdempotencyKey(idempotencyKey) {
    return this.db.prepare(`
      SELECT id, employee_id as employeeId, location_id as locationId, leave_type as leaveType,
             start_date as startDate, end_date as endDate, days, status, manager_id as managerId,
             comment, hcm_transaction_id as hcmTransactionId, idempotency_key as idempotencyKey,
             created_at as createdAt, updated_at as updatedAt
      FROM time_off_requests WHERE idempotency_key = ?
    `).get(idempotencyKey);
  }

  create(request) {
    this.db.prepare(`
      INSERT INTO time_off_requests (
        id, employee_id, location_id, leave_type, start_date, end_date, days, status, manager_id,
        comment, hcm_transaction_id, idempotency_key, created_at, updated_at
      ) VALUES (
        @id, @employeeId, @locationId, @leaveType, @startDate, @endDate, @days, @status, @managerId,
        @comment, @hcmTransactionId, @idempotencyKey, @createdAt, @updatedAt
      )
    `).run(request);
    return this.findById(request.id);
  }

  updateStatus(id, status, extra) {
    const now = new Date().toISOString();
    this.db.prepare(`
      UPDATE time_off_requests
      SET status = @status,
          manager_id = COALESCE(@managerId, manager_id),
          comment = COALESCE(@comment, comment),
          hcm_transaction_id = COALESCE(@hcmTransactionId, hcm_transaction_id),
          updated_at = @updatedAt
      WHERE id = @id
    `).run({ id, status, managerId: extra.managerId, comment: extra.comment, hcmTransactionId: extra.hcmTransactionId, updatedAt: now });
    return this.findById(id);
  }

  createReservation(reservation) {
    this.db.prepare(`
      INSERT INTO reservations (request_id, employee_id, location_id, leave_type, days, active, created_at)
      VALUES (@requestId, @employeeId, @locationId, @leaveType, @days, 1, @createdAt)
    `).run(reservation);
  }

  deactivateReservation(requestId) {
    this.db.prepare(`UPDATE reservations SET active = 0 WHERE request_id = ?`).run(requestId);
  }

  logEvent(event) {
    this.db.prepare(`
      INSERT INTO audit_events (request_id, event_type, payload_json, created_at)
      VALUES (@requestId, @eventType, @payloadJson, @createdAt)
    `).run(event);
  }
};
TimeOffRepository = __decorate([
  Injectable(),
  __param(0, Inject(DB_TOKEN)),
], TimeOffRepository);

module.exports = { TimeOffRepository };
