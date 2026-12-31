/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.e2e-spec.ts$',
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  testEnvironment: 'node',
  // The e2e suites boot a full Nest app and seed users. Running them in
  // parallel while Resend/DB calls overlap exceeded the old 5s default; keep
  // the suite deterministic for CI and local verification.
  maxWorkers: 1,
  testTimeout: 30000,
};
