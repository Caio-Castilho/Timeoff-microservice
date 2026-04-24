const { Module } = require('@nestjs/common');
const { __decorate } = require('../common/decorators');
const { BalanceRepository } = require('./balance.repository');
const { BalancesService } = require('./balances.service');
const { BalancesController } = require('./balances.controller');
const { DatabaseModule } = require('../database/database.module');

let BalancesModule = class BalancesModule {};
BalancesModule = __decorate([
  Module({
    imports: [DatabaseModule],
    providers: [BalanceRepository, BalancesService],
    controllers: [BalancesController],
    exports: [BalanceRepository, BalancesService],
  }),
], BalancesModule);

module.exports = { BalancesModule };
