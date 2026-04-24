const { createMockHcmServer } = require('./test/helpers/mock-hcm-server');

const hcm = createMockHcmServer([
  {
    employeeId: 'emp-1',
    locationId: 'BR-SP',
    leaveType: 'VACATION',
    availableDays: 10,
  },
]);

console.log(`Mock HCM running at ${hcm.baseUrl}`);
console.log('Press Ctrl+C to stop.');

process.stdin.resume();

process.on('SIGINT', async () => {
  await hcm.close();
  process.exit(0);
});