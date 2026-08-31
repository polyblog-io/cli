/* Copyright 2013 - 2024 Waiterio LLC */

// The product API origin. POLYBLOG_API_URL overrides — the same contract as
// the `service: 'api'` branch of cliGetUrl.js (the esbuild-time replacement
// the bundled @polyblog/client resolves URLs through). It stays
// dependency-free so the unbundled CLI and skills drift test can import it.
//
// `signup` needs it directly rather than going through @polyblog/client: the
// client attaches whatever credential it already has, and signup is the one
// call that must be made with no credential but the email and password being
// registered.
export default function getApiUrl() {
  return process.env.POLYBLOG_API_URL || 'https://api.polyblog.io'
}
