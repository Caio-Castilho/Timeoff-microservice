const { Module } = require('@nestjs/common');
const { __decorate } = require('../common/decorators');
const { BalancesModule } = require('../balances/balances.module');
const { HcmClient } = require('./hcm.client');
const { TimeOffRepository } = require('./timeoff.repository');
const { TimeOffService } = require('./timeoff.service');
const { TimeOffController } = require('./timeoff.controller');
const { DatabaseModule } = require('../database/database.module');

let TimeOffModule = class TimeOffModule {};
TimeOffModule = __decorate([
  Module({
    imports: [DatabaseModule, BalancesModule],
    providers: [HcmClient, TimeOffRepository, TimeOffService],
    controllers: [TimeOffController],
    exports: [TimeOffRepository, TimeOffService, HcmClient],
  }),
], TimeOffModule);

module.exports = { TimeOffModule };
