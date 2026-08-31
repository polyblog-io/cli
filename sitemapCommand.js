/* Copyright 2013 - 2024 Waiterio LLC */

import { fail, printJson, withJson } from '@monorepool/agentfirst/output.js'
import getSitemapUrls from '@polyblog/client/getSitemapUrls.js'
import commander from 'commander'

import ensureAuth from './ensureAuth.js'
import getConfig from './getConfig.js'

function dim(text) {
  return `\x1b[2m${text}\x1b[0m`
}
function bold(text) {
  return `\x1b[1m${text}\x1b[0m`
}

function sitemapCommand() {
  const command = new commander.Command('sitemap')
  command.description(
    'inspect the blog customDomain sitemap (used by article generation for internal links)',
  )

  withJson(
    command
      .command('urls')
      .description('list URLs extracted from <customDomain>/sitemap.xml')
      .option(
        '--locale <locale>',
        'filter to a single locale (two-letter code)',
      )
      .option('--max-urls <n>', 'cap on URLs returned', '50')
      .option('--blog-id <id>', 'blog id (defaults to polyblog.json)'),
  ).action(async options => {
    try {
      await ensureAuth()

      const config = getConfig() || {}
      const blogId = options.blogId || config.blogId
      if (!blogId) {
        fail(
          new Error(
            'Missing blogId. Run from a directory with polyblog.json or pass --blog-id',
          ),
          { json: options.json },
        )
        return
      }

      const parameters = { blogId, maxUrls: options.maxUrls }
      if (options.locale) parameters.locale = options.locale

      const result = await getSitemapUrls(parameters)

      if (options.json) {
        printJson(result)
        return
      }

      console.log(bold(`Base URL: ${result.baseUrl}`))
      console.log(dim(`Root sitemap: ${result.rootSitemap}`))
      if (result.childSitemaps?.length) {
        console.log(dim('Child sitemaps:'))
        result.childSitemaps.forEach(c => console.log(dim(`  - ${c}`)))
      }
      console.log()

      const byLocale = {}
      result.urls.forEach(u => {
        const key = u.locale || '(none)'
        byLocale[key] = (byLocale[key] || 0) + 1
      })
      console.log(bold(`Total URLs in sitemap: ${result.totalUrls}`))
      console.log(bold(`Returned: ${result.urls.length}`))
      console.log(
        `By locale: ${Object.entries(byLocale)
          .map(([l, n]) => `${l}=${n}`)
          .join(' ')}`,
      )
      console.log()

      console.log(bold('Sample (first 20):'))
      result.urls.slice(0, 20).forEach(u => {
        const locale = (u.locale || '-').padEnd(3)
        const lastmod = (u.lastmod || '-').padEnd(11)
        console.log(`  ${dim(locale)} ${dim(lastmod)} ${u.url}`)
      })
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  return command
}

export default sitemapCommand
