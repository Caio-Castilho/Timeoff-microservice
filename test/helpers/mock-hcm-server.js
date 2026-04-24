const express = require('express');

function createMockHcmServer(initialBalances) {
  const app = express();
  app.use(express.json());

  const balances = new Map();
  const keyFor = (employeeId, locationId, leaveType) => `${employeeId}::${locationId}::${leaveType}`;
  const seed = initialBalances || [];
  for (const item of seed) {
    balances.set(keyFor(item.employeeId, item.locationId, item.leaveType), {
      availableDays: item.availableDays,
    });
  }

  app.post('/validate', (req, res) => {
    const { employeeId, locationId, leaveType, days } = req.body;
    const balance = balances.get(keyFor(employeeId, locationId, leaveType));
    if (!balance) {
      return res.json({ ok: false, reason: 'INVALID_DIMENSIONS' });
    }
    if (Number(days) > Number(balance.availableDays)) {
      return res.json({ ok: false, reason: 'INSUFFICIENT_BALANCE' });
    }
    return res.json({ ok: true, balance: balance.availableDays });
  });

  app.post('/transactions', (req, res) => {
    const { employeeId, locationId, leaveType, days, operation, requestId } = req.body;
    const key = keyFor(employeeId, locationId, leaveType);
    const balance = balances.get(key);
    if (!balance) {
      return res.status(422).json({ ok: false, reason: 'INVALID_DIMENSIONS' });
    }
    if (operation === 'DEBIT') {
      if (Number(days) > Number(balance.availableDays)) {
        return res.status(422).json({ ok: false, reason: 'INSUFFICIENT_BALANCE' });
      }
      balance.availableDays = Number(balance.availableDays) - Number(days);
    }
    if (operation === 'CREDIT') {
      balance.availableDays = Number(balance.availableDays) + Number(days);
    }
    return res.json({ ok: true, transactionId: `txn-${requestId || Date.now()}`, availableDays: balance.availableDays });
  });

  app.post('/admin/set-balance', (req, res) => {
    const { employeeId, locationId, leaveType, availableDays } = req.body;
    balances.set(keyFor(employeeId, locationId, leaveType), { availableDays });
    res.json({ ok: true });
  });

  app.get('/admin/balance', (req, res) => {
    const item = balances.get(keyFor(req.query.employeeId, req.query.locationId, req.query.leaveType));
    res.json(item || null);
  });

  const server = app.listen(0);
  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { createMockHcmServer };
