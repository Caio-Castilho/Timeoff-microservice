const { Module } = require('@nestjs/common');
const { __decorate } = require('./common/decorators');
const { DatabaseModule } = require('./database/database.module');
const { BalancesModule } = require('./balances/balances.module');
const { TimeOffModule } = require('./timeoff/timeoff.module');
const { SyncModule } = require('./sync/sync.module');

let AppModule = class AppModule {};
AppModule = __decorate([
  Module({
    imports: [DatabaseModule, BalancesModule, TimeOffModule, SyncModule],
  }),
], AppModule);

module.exports = { AppModule };
