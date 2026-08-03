/* Copyright 2013 - 2024 Waiterio LLC */

// The product API origin. POLYBLOG_API_URL overrides — the same contract as
// the `service: 'api'` branch of cliGetUrl.js (the esbuild-time replacement
// the bundled @polyblog/client resolves URLs through), but in CommonJS so the
// unbundled CLI (`node index.js`) and the skills drift test can require it too.
//
// `signup` needs it directly rather than going through @polyblog/client: the
// client attaches whatever credential it already has, and signup is the one
// call that must be made with no credential but the email and password being
// registered.
module.exports = function getApiUrl() {
  return process.env.POLYBLOG_API_URL || 'https://api.polyblog.io'
}
