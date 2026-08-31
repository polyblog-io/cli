#!/usr/bin/env node
/* Copyright 2013 - 2024 Waiterio LLC */
import { existsSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Default to the production API. The published CLI runs outside the monorepo,
// where @monorepool/env would otherwise fall back to development (localhost)
// whenever NODE_ENV is unset. An explicit WAITERIO_ENV or POLYBLOG_API_URL
// still overrides — needed only when testing against a non-production
// deployment.
if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  if (!process.env.WAITERIO_ENV) {
    process.env.WAITERIO_ENV = 'production'
  }

  const { default: program } = await import('./program.js')

  program.parse(process.argv)
}
