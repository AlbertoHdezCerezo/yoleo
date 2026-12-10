/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  // Pure ESM project ("type": "module") — no transform, tests run natively
  // via NODE_OPTIONS=--experimental-vm-modules (see the npm test script).
  transform: {},
  testMatch: ['**/test/**/*.test.js'],
  // Writes every registry's index.js (scripts/registries.js) before the tests import them.
  globalSetup: './test/support/global_setup.js',
  // Gives jsdom the browser's text encoding before each test file imports anything.
  setupFiles: ['./test/support/text_encoding.js']
}
