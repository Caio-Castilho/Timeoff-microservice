const { Inject, Injectable } = require('@nestjs/common');
const { __decorate, __param } = require('../common/decorators');
const { DB_TOKEN } = require('../common/constants');

let BalanceRepository = class BalanceRepository {
  constructor(db) {
    this.db = db;
  }

  upsert(balance) {
    this.db.prepare(`
      INSERT INTO balances (employee_id, location_id, leave_type, available_days, hcm_version, last_synced_at)
      VALUES (@employeeId, @locationId, @leaveType, @availableDays, @hcmVersion, @lastSyncedAt)
      ON CONFLICT(employee_id, location_id, leave_type)
      DO UPDATE SET
        available_days = excluded.available_days,
        hcm_version = excluded.hcm_version,
        last_synced_at = excluded.last_synced_at
    `).run(balance);
  }

  upsertMany(balances) {
    const transaction = this.db.transaction((items) => {
      for (const item of items) this.upsert(item);
    });
    transaction(balances);
  }

  get(employeeId, locationId, leaveType) {
    return this.db.prepare(`
      SELECT employee_id as employeeId, location_id as locationId, leave_type as leaveType,
             available_days as availableDays, hcm_version as hcmVersion, last_synced_at as lastSyncedAt
      FROM balances
      WHERE employee_id = ? AND location_id = ? AND leave_type = ?
    `).get(employeeId, locationId, leaveType);
  }

  listReservations(employeeId, locationId, leaveType) {
    return this.db.prepare(`
      SELECT IFNULL(SUM(days), 0) as reservedDays
      FROM reservations
      WHERE employee_id = ? AND location_id = ? AND leave_type = ? AND active = 1
    `).get(employeeId, locationId, leaveType);
  }
};
BalanceRepository = __decorate([
  Injectable(),
  __param(0, Inject(DB_TOKEN)),
], BalanceRepository);

module.exports = { BalanceRepository };
