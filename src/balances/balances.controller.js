const { Controller, Get, Query } = require('@nestjs/common');
const { __param } = require('../common/decorators');
const { __decorate } = require('../common/decorators');

let BalancesController = class BalancesController {
  constructor(balancesService) {
    this.balancesService = balancesService;
  }

  getBalance(query) {
    return this.balancesService.getAvailableBalance(query.employeeId, query.locationId, query.leaveType);
  }
};
__decorate([
  Get(),
  __param(0, Query()),
], BalancesController.prototype, 'getBalance', null);
Reflect.defineMetadata('design:paramtypes', [require('./balances.service').BalancesService], BalancesController);
BalancesController = __decorate([
  Controller('balances'),
], BalancesController);

module.exports = { BalancesController };
