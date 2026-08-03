#!/usr/bin/env node
/* Copyright 2013 - 2024 Waiterio LLC */

// Default to the production API. The published CLI runs outside the monorepo,
// where @monorepool/env would otherwise fall back to development (localhost)
// whenever NODE_ENV is unset. An explicit WAITERIO_ENV or POLYBLOG_API_URL
// still overrides — needed only when testing against a non-production
// deployment.
if (!process.env.WAITERIO_ENV) {
  process.env.WAITERIO_ENV = 'production'
}

const program = require('commander')
const articlesCommand = require('./articlesCommand.js')
const blogsCommand = require('./blogsCommand.js')
const loginCommand = require('./loginCommand.js')
const logoutCommand = require('./logoutCommand.js')
const sitemapCommand = require('./sitemapCommand.js')
const skillsCommand = require('./skillsCommand.js')
const topicsCommand = require('./topicsCommand.js')
const packageJson = require('./package.json')

program
  .name('polyblog')
  .description('polyblog cli')
  .version(packageJson.version)
  .addCommand(articlesCommand())
  .addCommand(blogsCommand())
  .addCommand(loginCommand())
  .addCommand(logoutCommand())
  .addCommand(sitemapCommand())
  .addCommand(skillsCommand())
  .addCommand(topicsCommand())
  .parse(process.argv)
