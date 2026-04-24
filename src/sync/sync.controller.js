const { Body, Controller, Post } = require('@nestjs/common');
const { __decorate, __param } = require('../common/decorators');

let SyncController = class SyncController {
  constructor(syncService) {
    this.syncService = syncService;
  }

  ingestBatch(body) {
    return this.syncService.ingestBatch(body);
  }
};
__decorate([
  Post('batch'),
  __param(0, Body()),
], SyncController.prototype, 'ingestBatch', null);
Reflect.defineMetadata('design:paramtypes', [require('./sync.service').SyncService], SyncController);
SyncController = __decorate([
  Controller('sync/hcm'),
], SyncController);

module.exports = { SyncController };
