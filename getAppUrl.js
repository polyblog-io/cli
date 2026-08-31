/* Copyright 2013 - 2024 Waiterio LLC */

// The login page origin. POLYBLOG_APP_URL overrides — the same contract as
// cliGetUrl.js (the esbuild-time replacement the bundled @polyblog/client
// resolves URLs through). Keeping it dependency-free also lets the unbundled
// CLI and skills drift test import it directly.
export default function getAppUrl() {
  return process.env.POLYBLOG_APP_URL || 'https://app.polyblog.io'
}
