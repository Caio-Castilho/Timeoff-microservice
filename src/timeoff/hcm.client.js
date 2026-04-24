const { Injectable } = require('@nestjs/common');
const { __decorate } = require('../common/decorators');
const axios = require('axios');

let HcmClient = class HcmClient {
  constructor() {
    this.http = axios.create({
      baseURL: process.env.HCM_BASE_URL || 'http://localhost:4010',
      timeout: 3000,
    });
  }

  async validateBalance(payload) {
    const response = await this.http.post('/validate', payload);
    return response.data;
  }

  async applyDebit(payload) {
    const response = await this.http.post('/transactions', { ...payload, operation: 'DEBIT' });
    return response.data;
  }

  async applyCredit(payload) {
    const response = await this.http.post('/transactions', { ...payload, operation: 'CREDIT' });
    return response.data;
  }
};
HcmClient = __decorate([
  Injectable(),
], HcmClient);

module.exports = { HcmClient };
