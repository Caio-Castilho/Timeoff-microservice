const { Module } = require('@nestjs/common');
const { __decorate } = require('../common/decorators');
const { DB_TOKEN } = require('../common/constants');
const { createDatabase } = require('./database.provider');

let DatabaseModule = class DatabaseModule {};
DatabaseModule = __decorate([
  Module({
    providers: [
      {
        provide: DB_TOKEN,
        useFactory: () => createDatabase(),
      },
    ],
    exports: [DB_TOKEN],
  }),
], DatabaseModule);

module.exports = { DatabaseModule };
