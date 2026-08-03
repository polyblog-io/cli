/* Copyright 2013 - 2024 Waiterio LLC */

// Build-time replacement for the monorepo URL resolver. The published CLI
// only ever needs this product's own public URLs, so the full internal
// domain/port registry never enters the npm bundle. Overrides:
// POLYBLOG_API_URL and POLYBLOG_APP_URL.
export default function getUrl({ service } = {}) {
  if (service === 'api') {
    return process.env.POLYBLOG_API_URL || 'https://api.polyblog.io'
  }
  if (service === 'app') {
    return process.env.POLYBLOG_APP_URL || 'https://app.polyblog.io'
  }
  return 'https://www.polyblog.io'
}
