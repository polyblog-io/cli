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

const commander = require('commander')
const loginCommand = require('@monorepool/agentfirst/loginCommand.js')
const logoutCommand = require('@monorepool/agentfirst/logoutCommand.js')
const schemaCommand = require('@monorepool/agentfirst/schemaCommand.js')
const skillsCommand = require('@monorepool/agentfirst/skillsCommand.js')
const { setApiKeyForPolyblogClient } = require('@polyblog/client/apiKey.js')
const getBlogs = require('@polyblog/client/getBlogs.js').default
const articlesCommand = require('./articlesCommand.js')
const blogsCommand = require('./blogsCommand.js')
const getAppUrl = require('./getAppUrl.js')
const session = require('./session.js')
const signupCommand = require('./signupCommand.js')
const sitemapCommand = require('./sitemapCommand.js')
const topicsCommand = require('./topicsCommand.js')
const packageJson = require('./package.json')

const BINARY_NAME = 'polyblog'
const ENV_KEY_NAME = 'POLYBLOG_API_KEY'

const program = new commander.Command()

program
  .name(BINARY_NAME)
  .description('polyblog cli')
  .version(packageJson.version)
  // `signup` before `login`: an agent sent at polyblog.io for the first time
  // has no account to log into, and that was the one step it could not do
  // without a person at the browser.
  .addCommand(signupCommand())
  .addCommand(
    loginCommand({
      binaryName: BINARY_NAME,
      appUrl: getAppUrl(),
      session,
      envKeyName: ENV_KEY_NAME,
      // One cheap authenticated GET so a wrong key fails at login instead of
      // at the first real command.
      verify: async () => {
        setApiKeyForPolyblogClient(session.getApiKeySecret())
        const blogs = await getBlogs()

        return `Logged in with an API key — ${blogs.length} blog(s) visible.`
      },
    }),
  )
  .addCommand(
    logoutCommand({
      binaryName: BINARY_NAME,
      session,
      envKeyName: ENV_KEY_NAME,
    }),
  )
  .addCommand(articlesCommand())
  .addCommand(blogsCommand())
  .addCommand(sitemapCommand())
  .addCommand(skillsCommand({ baseDirectory: __dirname }))
  .addCommand(topicsCommand())
  .addCommand(schemaCommand({ program }))
  .parse(process.argv)
