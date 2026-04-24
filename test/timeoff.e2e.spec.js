require('reflect-metadata');
const path = require('path');
const fs = require('fs');
const request = require('supertest');
const { Test } = require('@nestjs/testing');
const { AppModule } = require('../src/app.module');
const { createMockHcmServer } = require('./helpers/mock-hcm-server');

describe('TimeOff Microservice', () => {
  let app;
  let hcm;
  let dbPath;

  beforeEach(async () => {
    dbPath = path.join(__dirname, `tmp-${Date.now()}-${Math.random()}.sqlite`);
    process.env.DB_PATH = dbPath;
    hcm = createMockHcmServer([
      { employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION', availableDays: 10 },
    ]);
    process.env.HCM_BASE_URL = hcm.baseUrl;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    if (app) await app.close();
    if (hcm) await hcm.close();
    if (dbPath && fs.existsSync(dbPath)) {
      try {
        fs.unlinkSync(dbPath);
      } catch (err) {
        if (err.code !== 'EBUSY') throw err;
      }
    }
  });

  async function seedBalance(days) {
    await request(app.getHttpServer())
      .post('/sync/hcm/batch')
      .send({ balances: [{ employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION', availableDays: days }] })
      .expect(201);
  }

  test('creates a pending request when local and HCM balances are valid', async () => {
    await seedBalance(10);

    const response = await request(app.getHttpServer())
      .post('/time-off-requests')
      .set('Idempotency-Key', 'req-1')
      .send({
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        leaveType: 'VACATION',
        startDate: '2026-05-10',
        endDate: '2026-05-11',
        days: 2,
      })
      .expect(201);

    expect(response.body.status).toBe('PENDING_APPROVAL');

    const balance = await request(app.getHttpServer())
      .get('/balances')
      .query({ employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION' })
      .expect(200);

    expect(balance.body.effectiveAvailableDays).toBe(8);
    expect(balance.body.reservedDays).toBe(2);
  });

  test('returns same request for repeated idempotency key', async () => {
    await seedBalance(10);
    const payload = {
      employeeId: 'emp-1',
      locationId: 'BR-SP',
      leaveType: 'VACATION',
      startDate: '2026-05-10',
      endDate: '2026-05-11',
      days: 2,
    };

    const first = await request(app.getHttpServer())
      .post('/time-off-requests')
      .set('Idempotency-Key', 'repeatable')
      .send(payload)
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/time-off-requests')
      .set('Idempotency-Key', 'repeatable')
      .send(payload)
      .expect(201);

    expect(second.body.id).toBe(first.body.id);
  });

  test('blocks request when local effective balance is insufficient even before HCM call', async () => {
    await seedBalance(1);

    const response = await request(app.getHttpServer())
      .post('/time-off-requests')
      .set('Idempotency-Key', 'insufficient-local')
      .send({
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        leaveType: 'VACATION',
        startDate: '2026-05-10',
        endDate: '2026-05-12',
        days: 2,
      })
      .expect(409);

    expect(response.body.message).toMatch(/Insufficient local effective balance/);
  });

  test('approves request and debits HCM after revalidation', async () => {
    await seedBalance(10);
    const created = await request(app.getHttpServer())
      .post('/time-off-requests')
      .set('Idempotency-Key', 'approve-1')
      .send({
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        leaveType: 'VACATION',
        startDate: '2026-05-10',
        endDate: '2026-05-11',
        days: 2,
      })
      .expect(201);

    const approved = await request(app.getHttpServer())
      .post(`/time-off-requests/${created.body.id}/approve`)
      .send({ managerId: 'mgr-1', comment: 'Approved' })
      .expect(201);

    expect(approved.body.status).toBe('APPROVED');
    expect(approved.body.hcmTransactionId).toContain('txn-');

    const hcmBalance = await request(hcm.baseUrl)
      .get('/admin/balance')
      .query({ employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION' })
      .expect(200);

    expect(hcmBalance.body.availableDays).toBe(8);
  });

  test('fails approval if HCM balance changed independently after request creation', async () => {
    await seedBalance(10);
    const created = await request(app.getHttpServer())
      .post('/time-off-requests')
      .set('Idempotency-Key', 'approve-2')
      .send({
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        leaveType: 'VACATION',
        startDate: '2026-05-10',
        endDate: '2026-05-16',
        days: 6,
      })
      .expect(201);

    await request(hcm.baseUrl)
      .post('/admin/set-balance')
      .send({ employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION', availableDays: 4 })
      .expect(200);

    const failed = await request(app.getHttpServer())
      .post(`/time-off-requests/${created.body.id}/approve`)
      .send({ managerId: 'mgr-1' })
      .expect(201);

    expect(failed.body.status).toBe('FAILED_REVALIDATION');

    const balance = await request(app.getHttpServer())
      .get('/balances')
      .query({ employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION' })
      .expect(200);

    expect(balance.body.reservedDays).toBe(0);
    expect(balance.body.effectiveAvailableDays).toBe(10);
  });

  test('ingests HCM batch and updates displayed effective balance', async () => {
    await seedBalance(10);
    await request(app.getHttpServer())
      .post('/time-off-requests')
      .set('Idempotency-Key', 'batch-1')
      .send({
        employeeId: 'emp-1',
        locationId: 'BR-SP',
        leaveType: 'VACATION',
        startDate: '2026-05-10',
        endDate: '2026-05-11',
        days: 2,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/sync/hcm/batch')
      .send({ balances: [{ employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION', availableDays: 15 }] })
      .expect(201);

    const balance = await request(app.getHttpServer())
      .get('/balances')
      .query({ employeeId: 'emp-1', locationId: 'BR-SP', leaveType: 'VACATION' })
      .expect(200);

    expect(balance.body.availableDays).toBe(15);
    expect(balance.body.effectiveAvailableDays).toBe(13);
  });
});
