const { Injectable, NotFoundException } = require('@nestjs/common');
const { __decorate } = require('../common/decorators');

let BalancesService = class BalancesService {
  constructor(balanceRepository) {
    this.balanceRepository = balanceRepository;
  }

  getAvailableBalance(employeeId, locationId, leaveType) {
    const snapshot = this.balanceRepository.get(employeeId, locationId, leaveType);
    if (!snapshot) {
      throw new NotFoundException('Balance snapshot not found');
    }
    const reservationRow = this.balanceRepository.listReservations(employeeId, locationId, leaveType);
    return {
      ...snapshot,
      reservedDays: Number(reservationRow.reservedDays || 0),
      effectiveAvailableDays: Number(snapshot.availableDays) - Number(reservationRow.reservedDays || 0),
    };
  }
};
Reflect.defineMetadata('design:paramtypes', [require('./balance.repository').BalanceRepository], BalancesService);
BalancesService = __decorate([
  Injectable(),
], BalancesService);

module.exports = { BalancesService };
