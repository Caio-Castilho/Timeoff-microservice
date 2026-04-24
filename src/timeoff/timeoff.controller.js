const { Body, Controller, Get, Headers, Param, Post } = require('@nestjs/common');
const { __decorate, __param } = require('../common/decorators');

let TimeOffController = class TimeOffController {
  constructor(timeOffService, timeOffRepository) {
    this.timeOffService = timeOffService;
    this.timeOffRepository = timeOffRepository;
  }

  create(body, headers) {
    return this.timeOffService.createRequest(body, headers['idempotency-key']);
  }

  approve(id, body) {
    return this.timeOffService.approveRequest(id, body || {});
  }

  reject(id, body) {
    return this.timeOffService.rejectRequest(id, body || {});
  }

  getById(id) {
    return this.timeOffRepository.findById(id);
  }
};
__decorate([
  Post(),
  __param(0, Body()),
  __param(1, Headers()),
], TimeOffController.prototype, 'create', null);
__decorate([
  Post(':id/approve'),
  __param(0, Param('id')),
  __param(1, Body()),
], TimeOffController.prototype, 'approve', null);
__decorate([
  Post(':id/reject'),
  __param(0, Param('id')),
  __param(1, Body()),
], TimeOffController.prototype, 'reject', null);
__decorate([
  Get(':id'),
  __param(0, Param('id')),
], TimeOffController.prototype, 'getById', null);
Reflect.defineMetadata('design:paramtypes', [require('./timeoff.service').TimeOffService, require('./timeoff.repository').TimeOffRepository], TimeOffController);
TimeOffController = __decorate([
  Controller('time-off-requests'),
], TimeOffController);

module.exports = { TimeOffController };
