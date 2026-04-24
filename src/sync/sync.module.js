const { Module } = require('@nestjs/common');
const { __decorate } = require('../common/decorators');
const { BalancesModule } = require('../balances/balances.module');
const { SyncService } = require('./sync.service');
const { SyncController } = require('./sync.controller');

let SyncModule = class SyncModule {};
SyncModule = __decorate([
  Module({
    imports: [BalancesModule],
    providers: [SyncService],
    controllers: [SyncController],
  }),
], SyncModule);

module.exports = { SyncModule };
