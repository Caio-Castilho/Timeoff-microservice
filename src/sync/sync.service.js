const { Injectable, BadRequestException } = require('@nestjs/common');
const { __decorate } = require('../common/decorators');

let SyncService = class SyncService {
  constructor(balanceRepository) {
    this.balanceRepository = balanceRepository;
  }

  ingestBatch(payload) {
    if (!payload || !Array.isArray(payload.balances)) {
      throw new BadRequestException('balances array is required');
    }
    const now = new Date().toISOString();
    const normalized = payload.balances.map((item) => ({
      employeeId: item.employeeId,
      locationId: item.locationId,
      leaveType: item.leaveType,
      availableDays: item.availableDays,
      hcmVersion: item.hcmVersion || payload.hcmVersion || null,
      lastSyncedAt: now,
    }));
    this.balanceRepository.upsertMany(normalized);
    return {
      imported: normalized.length,
      syncedAt: now,
    };
  }
};
Reflect.defineMetadata('design:paramtypes', [require('../balances/balance.repository').BalanceRepository], SyncService);
SyncService = __decorate([
  Injectable(),
], SyncService);

module.exports = { SyncService };
