/* Copyright 2013 - 2024 Waiterio LLC */

import { fileURLToPath } from 'node:url'

import loginCommand from '@monorepool/agentfirst/loginCommand.js'
import logoutCommand from '@monorepool/agentfirst/logoutCommand.js'
import schemaCommand from '@monorepool/agentfirst/schemaCommand.js'
import skillsCommand from '@monorepool/agentfirst/skillsCommand.js'
import { setApiKeyForPolyblogClient } from '@polyblog/client/apiKey.js'
import getBlogs from '@polyblog/client/getBlogs.js'
import commander from 'commander'

import articlesCommand from './articlesCommand.js'
import blogsCommand from './blogsCommand.js'
import brand from './brand.js'
import getApiUrl from './getApiUrl.js'
import getAppUrl from './getAppUrl.js'
import packageJson from './package.json' with { type: 'json' }
import session from './session.js'
import signupCommand from './signupCommand.js'
import sitemapCommand from './sitemapCommand.js'
import topicsCommand from './topicsCommand.js'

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
      ...brand,
      binaryName: BINARY_NAME,
      appUrl: getAppUrl(),
      getApiUrl,
      version: packageJson.version,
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
  .addCommand(
    skillsCommand({
      baseDirectory: fileURLToPath(new URL('.', import.meta.url)),
    }),
  )
  .addCommand(topicsCommand())
  .addCommand(schemaCommand({ program }))

export default program
