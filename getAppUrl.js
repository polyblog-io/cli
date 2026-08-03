/* Copyright 2013 - 2024 Waiterio LLC */

// The login page origin. POLYBLOG_APP_URL overrides — the same contract as
// cliGetUrl.js (the esbuild-time replacement the bundled @polyblog/client
// resolves URLs through), but in CommonJS so the unbundled CLI
// (`node index.js`) and the skills drift test can require it too.
module.exports = function getAppUrl() {
  return process.env.POLYBLOG_APP_URL || 'https://app.polyblog.io'
}
