/* Copyright 2013 - 2024 Waiterio LLC */
const commander = require('commander')
const rehydrateSession = require('./session/rehydrateSession.js')
const isLoggedInSession = require('./session/isLoggedInSession.js')
const login = require('./login.js')
const getConfig = require('./getConfig.js')
const getSitemapUrls = require('@polyblog/client/getSitemapUrls.js').default

async function ensureLoggedIn() {
  await rehydrateSession()

  if (!isLoggedInSession()) {
    console.log('Please login first')
    await login()
    await rehydrateSession()
  }
}

function dim(text) {
  return `\x1b[2m${text}\x1b[0m`
}
function bold(text) {
  return `\x1b[1m${text}\x1b[0m`
}

function sitemapCommand() {
  const command = new commander.Command('sitemap')
  command.description('inspect the blog customDomain sitemap (used by article generation for internal links)')

  command
    .command('urls')
    .description('list URLs extracted from <customDomain>/sitemap.xml')
    .option('--locale <locale>', 'filter to a single locale (two-letter code)')
    .option('--max-urls <n>', 'cap on URLs returned', '50')
    .option('--blog-id <id>', 'blog id (defaults to polyblog.json)')
    .option('--json', 'output raw JSON')
    .action(async options => {
      try {
        await ensureLoggedIn()

        const config = getConfig() || {}
        const blogId = options.blogId || config.blogId
        if (!blogId) {
          console.log('Missing blogId. Run from a directory with polyblog.json or pass --blog-id')
          return
        }

        const parameters = { blogId, maxUrls: options.maxUrls }
        if (options.locale) parameters.locale = options.locale

        const result = await getSitemapUrls(parameters)

        if (options.json) {
          console.log(JSON.stringify(result, null, 2))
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
        console.log(`By locale: ${Object.entries(byLocale).map(([l, n]) => `${l}=${n}`).join(' ')}`)
        console.log()

        console.log(bold('Sample (first 20):'))
        result.urls.slice(0, 20).forEach(u => {
          const locale = (u.locale || '-').padEnd(3)
          const lastmod = (u.lastmod || '-').padEnd(11)
          console.log(`  ${dim(locale)} ${dim(lastmod)} ${u.url}`)
        })
      } catch (error) {
        console.log('error', error)
      }
    })

  return command
}

module.exports = sitemapCommand
