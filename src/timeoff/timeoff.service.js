const {
  Injectable,
  ConflictException,
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} = require('@nestjs/common');
const { __decorate } = require('../common/decorators');
const { randomUUID } = require('crypto');

const STATUS = {
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  FAILED_REVALIDATION: 'FAILED_REVALIDATION',
};

let TimeOffService = class TimeOffService {
  constructor(balanceRepository, timeOffRepository, hcmClient) {
    this.balanceRepository = balanceRepository;
    this.timeOffRepository = timeOffRepository;
    this.hcmClient = hcmClient;
  }

  computeEffectiveAvailable(employeeId, locationId, leaveType) {
    const snapshot = this.balanceRepository.get(employeeId, locationId, leaveType);
    if (!snapshot) {
      throw new NotFoundException('Balance snapshot not found');
    }
    const reservationRow = this.balanceRepository.listReservations(employeeId, locationId, leaveType);
    return Number(snapshot.availableDays) - Number(reservationRow.reservedDays || 0);
  }

  async createRequest(payload, idempotencyKey) {
    if (!idempotencyKey) {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    const existing = this.timeOffRepository.findByIdempotencyKey(idempotencyKey);
    if (existing) return existing;

    const effectiveAvailable = this.computeEffectiveAvailable(payload.employeeId, payload.locationId, payload.leaveType);
    if (payload.days <= 0) {
      throw new BadRequestException('days must be greater than zero');
    }
    if (payload.days > effectiveAvailable) {
      throw new ConflictException('Insufficient local effective balance');
    }

    const hcmValidation = await this.hcmClient.validateBalance(payload);
    if (!hcmValidation.ok) {
      throw new UnprocessableEntityException(hcmValidation.reason || 'HCM validation failed');
    }

    const now = new Date().toISOString();
    const id = randomUUID();
    const request = this.timeOffRepository.create({
      id,
      employeeId: payload.employeeId,
      locationId: payload.locationId,
      leaveType: payload.leaveType,
      startDate: payload.startDate,
      endDate: payload.endDate,
      days: payload.days,
      status: STATUS.PENDING_APPROVAL,
      managerId: null,
      comment: payload.comment || null,
      hcmTransactionId: null,
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    });

    this.timeOffRepository.createReservation({
      requestId: id,
      employeeId: payload.employeeId,
      locationId: payload.locationId,
      leaveType: payload.leaveType,
      days: payload.days,
      createdAt: now,
    });

    this.timeOffRepository.logEvent({
      requestId: id,
      eventType: 'REQUEST_CREATED',
      payloadJson: JSON.stringify({ payload, hcmValidation }),
      createdAt: now,
    });

    return request;
  }

  async approveRequest(id, payload) {
    const existing = this.timeOffRepository.findById(id);
    if (!existing) throw new NotFoundException('Request not found');
    if (existing.status !== STATUS.PENDING_APPROVAL) {
      throw new ConflictException('Only pending requests can be approved');
    }

    const revalidation = await this.hcmClient.validateBalance({
      employeeId: existing.employeeId,
      locationId: existing.locationId,
      leaveType: existing.leaveType,
      days: existing.days,
    });

    if (!revalidation.ok) {
      this.timeOffRepository.deactivateReservation(id);
      const failed = this.timeOffRepository.updateStatus(id, STATUS.FAILED_REVALIDATION, {
        managerId: payload.managerId,
        comment: payload.comment || revalidation.reason || 'Revalidation failed',
      });
      this.timeOffRepository.logEvent({
        requestId: id,
        eventType: 'REQUEST_FAILED_REVALIDATION',
        payloadJson: JSON.stringify(revalidation),
        createdAt: new Date().toISOString(),
      });
      return failed;
    }

    const debit = await this.hcmClient.applyDebit({
      employeeId: existing.employeeId,
      locationId: existing.locationId,
      leaveType: existing.leaveType,
      days: existing.days,
      requestId: existing.id,
    });
    
    const currentSnapshot = this.balanceRepository.get(
      existing.employeeId,
      existing.locationId,
      existing.leaveType
    );
    
    if (currentSnapshot) {
      this.balanceRepository.upsert({
        employeeId: existing.employeeId,
        locationId: existing.locationId,
        leaveType: existing.leaveType,
        availableDays: Number(currentSnapshot.availableDays) - Number(existing.days),
        hcmVersion: currentSnapshot.hcmVersion,
        lastSyncedAt: new Date().toISOString(),
      });
    }

    this.timeOffRepository.deactivateReservation(id);
    const approved = this.timeOffRepository.updateStatus(id, STATUS.APPROVED, {
      managerId: payload.managerId,
      comment: payload.comment || null,
      hcmTransactionId: debit.transactionId,
    });
    this.timeOffRepository.logEvent({
      requestId: id,
      eventType: 'REQUEST_APPROVED',
      payloadJson: JSON.stringify(debit),
      createdAt: new Date().toISOString(),
    });
    return approved;
  }

  async rejectRequest(id, payload) {
    const existing = this.timeOffRepository.findById(id);
    if (!existing) throw new NotFoundException('Request not found');
    if (existing.status !== STATUS.PENDING_APPROVAL) {
      throw new ConflictException('Only pending requests can be rejected');
    }
    this.timeOffRepository.deactivateReservation(id);
    const rejected = this.timeOffRepository.updateStatus(id, STATUS.REJECTED, {
      managerId: payload.managerId,
      comment: payload.comment || null,
    });
    this.timeOffRepository.logEvent({
      requestId: id,
      eventType: 'REQUEST_REJECTED',
      payloadJson: JSON.stringify(payload),
      createdAt: new Date().toISOString(),
    });
    return rejected;
  }
};
Reflect.defineMetadata('design:paramtypes', [require('../balances/balance.repository').BalanceRepository, require('./timeoff.repository').TimeOffRepository, require('./hcm.client').HcmClient], TimeOffService);
TimeOffService = __decorate([
  Injectable(),
], TimeOffService);

module.exports = { TimeOffService, STATUS };
