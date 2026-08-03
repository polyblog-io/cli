/* Copyright 2013 - 2024 Waiterio LLC */
const fs = require('node:fs')
const path = require('node:path')
const { inspect } = require('node:util')
const commander = require('commander')
const OpenAI = require('openai').default
const rehydrateSession = require('./session/rehydrateSession.js')
const isLoggedInSession = require('./session/isLoggedInSession.js')
const login = require('./login.js')
const getBlogs = require('@polyblog/client/getBlogs.js').default
const getBlog = require('@polyblog/client/getBlog.js').default
const addBlog = require('@polyblog/client/addBlog.js').default
const updateBlog = require('@polyblog/client/updateBlog.js').default
const updateBlogCover = require('@polyblog/client/updateBlogCover.js').default
const runAutopilotClient = require('@polyblog/client/runAutopilot.js').default

async function ensureLoggedIn() {
  await rehydrateSession()

  if (!isLoggedInSession()) {
    console.log('Please login first')
    await login()
    await rehydrateSession()
  }
}

function blogsCommand() {
  const command = new commander.Command('blogs')
  command.description('manage blogs')

  // polyblog blogs list
  command
    .command('list')
    .description('list blogs')
    .action(async () => {
      try {
        await ensureLoggedIn()

        const blogs = await getBlogs()

        if (blogs.length === 0) {
          console.log('No blogs found')
        } else {
          console.log(`Found ${blogs.length} blog(s):`)
          blogs.forEach((blog, index) => {
            const name = blog.name || blog._id
            const domain = blog.domain ? ` (${blog.domain})` : ''
            console.log(`${index + 1}. ${name}${domain} (${blog._id})`)
          })
        }
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs get [blogIdOrName]
  command
    .command('get [blogIdOrName]')
    .description('get blogs (raw JSON), or a single blog by id or name')
    .action(async blogIdOrName => {
      try {
        await ensureLoggedIn()

        if (blogIdOrName) {
          const blog = await getBlog(blogIdOrName)

          if (blog) {
            console.log(inspect(blog, { colors: true, depth: null }))
          } else {
            console.log('Blog not found')
          }
        } else {
          const blogs = await getBlogs()
          console.log(inspect(blogs, { colors: true, depth: null }))
        }
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs read <blogIdOrName>
  command
    .command('read <blogIdOrName>')
    .description('read a blog formatted for the terminal')
    .action(async blogIdOrName => {
      try {
        await ensureLoggedIn()

        const blog = await getBlog(blogIdOrName)

        if (!blog) {
          console.log('Blog not found')

          return
        }

        const dim = text => `\x1b[2m${text}\x1b[0m`
        const bold = text => `\x1b[1m${text}\x1b[0m`
        const cyan = text => `\x1b[36m${text}\x1b[0m`

        console.log()
        const name = blog.name || blog._id
        console.log(bold(name))
        const meta = [blog._id]
        if (blog.domain) meta.push(blog.domain)
        console.log(dim(meta.join('  ·  ')))
        console.log()

        const fields = []
        if (blog.organizationId) fields.push(`${cyan('organizationId')}  ${blog.organizationId}`)
        if (blog.domain) fields.push(`${cyan('domain')}  ${blog.domain}`)
        if (blog.locales?.length) fields.push(`${cyan('locales')}  ${blog.locales.join(', ')}`)
        if (blog.coverUrl) fields.push(`${cyan('coverUrl')}  ${blog.coverUrl}`)
        if (blog.creationTime) fields.push(`${cyan('created')}  ${blog.creationTime}`)
        if (blog.lastEditTime) fields.push(`${cyan('edited')}   ${blog.lastEditTime}`)
        if (blog.minimumWordsPerArticle != null) fields.push(`${cyan('minimumWordsPerArticle')}  ${blog.minimumWordsPerArticle}`)
        if (blog.minimumImagesPerArticle != null) fields.push(`${cyan('minimumImagesPerArticle')}  ${blog.minimumImagesPerArticle}`)
        if (blog.minimumInternalLinksPerArticle != null) fields.push(`${cyan('minimumInternalLinksPerArticle')}  ${blog.minimumInternalLinksPerArticle}`)

        if (fields.length > 0) {
          fields.forEach(line => console.log(line))
        }

        console.log()
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs update-cover <blogIdOrName> <filePath>
  command
    .command('update-cover <blogIdOrName> <filePath>')
    .description('upload a cover image for a blog')
    .action(async (blogIdOrName, filePath) => {
      try {
        await ensureLoggedIn()

        const blog = await getBlog(blogIdOrName)

        if (!blog) {
          console.log('Blog not found')

          return
        }

        const absolutePath = path.resolve(filePath)
        const fileBuffer = fs.readFileSync(absolutePath)
        const ext = path.extname(absolutePath).toLowerCase()
        const mimeTypes = {
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.png': 'image/png',
          '.webp': 'image/webp',
        }
        const mimeType = mimeTypes[ext] || 'image/jpeg'
        const base64 = fileBuffer.toString('base64')
        const dataUrl = `data:${mimeType};base64,${base64}`

        console.log('Uploading...')

        const { coverUrl } = await updateBlogCover(blog._id, dataUrl)

        console.log(`Cover URL: ${coverUrl}`)
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs generate-cover <blogIdOrName>
  command
    .command('generate-cover <blogIdOrName>')
    .description('generate an AI cover image for a blog')
    .option('--prompt [prompt]', 'custom prompt for image generation')
    .action(async (blogIdOrName, options) => {
      try {
        await ensureLoggedIn()

        const blog = await getBlog(blogIdOrName)

        if (!blog) {
          console.log('Blog not found')

          return
        }

        let prompt = options.prompt
        if (!prompt) {
          let name = blog.name || ''
          prompt = `Create a professional blog cover image for a blog named "${name}". The image should be visually appealing, relevant to the topic, and suitable as a blog header image. Do not include any text in the image.`
        }
        prompt = prompt.slice(0, 4000)

        console.log('Generating cover...')

        const openai = new OpenAI()

        const result = await openai.images.generate({
          model: 'gpt-image-1.5',
          prompt,
          size: '1536x1024',
          quality: 'medium',
          n: 1,
        })

        const base64 = result.data[0].b64_json
        const dataUrl = `data:image/jpeg;base64,${base64}`

        console.log('Uploading...')

        const { coverUrl } = await updateBlogCover(blog._id, dataUrl)

        console.log(`Cover URL: ${coverUrl}`)
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs create <name>
  command
    .command('create <name>')
    .description('create a new blog')
    .action(async name => {
      try {
        await ensureLoggedIn()

        const blog = await addBlog({ name })

        console.log(`Created blog: ${blog.name || name} (${blog._id})`)
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs set-autopilot <blogIdOrName>
  command
    .command('set-autopilot <blogIdOrName>')
    .description('configure the daily/weekly/monthly autopilot that publishes one article per tick')
    .option('--enabled', 'enable autopilot')
    .option('--disabled', 'disable autopilot')
    .option('--cadence <cadence>', 'one of: daily, weekly, monthly')
    .option('--hour <hour>', 'hour of day in UTC (0-23)')
    .option('--day-of-week <dow>', 'for weekly cadence: 0=Sun ... 6=Sat')
    .option('--day-of-month <dom>', 'for monthly cadence: 1-28')
    .option('--locale <locale>', 'locale to publish in (defaults to blog defaultLocale)')
    .option('--auto-publish', 'publish immediately instead of saving as draft')
    .option('--no-auto-publish', 'always save as draft (default)')
    .action(async (blogIdOrName, options) => {
      try {
        await ensureLoggedIn()

        const blog = await getBlog(blogIdOrName)
        if (!blog) {
          console.log('Blog not found')
          return
        }

        const next = { ...(blog.autopilot || {}) }
        if (options.enabled) next.enabled = true
        if (options.disabled) next.enabled = false
        if (options.cadence) {
          if (!['daily', 'weekly', 'monthly'].includes(options.cadence)) {
            console.log('--cadence must be one of: daily, weekly, monthly')
            return
          }
          next.cadence = options.cadence
        }
        if (options.hour !== undefined) {
          const h = Number(options.hour)
          if (!Number.isInteger(h) || h < 0 || h > 23) {
            console.log('--hour must be an integer 0-23 (UTC)')
            return
          }
          next.hourUtc = h
        }
        if (options.dayOfWeek !== undefined) {
          const d = Number(options.dayOfWeek)
          if (!Number.isInteger(d) || d < 0 || d > 6) {
            console.log('--day-of-week must be an integer 0-6 (0=Sun)')
            return
          }
          next.dayOfWeek = d
        }
        if (options.dayOfMonth !== undefined) {
          const d = Number(options.dayOfMonth)
          if (!Number.isInteger(d) || d < 1 || d > 28) {
            console.log('--day-of-month must be an integer 1-28')
            return
          }
          next.dayOfMonth = d
        }
        if (options.locale) next.locale = options.locale
        if (options.autoPublish === true) next.autoPublish = true
        if (options.autoPublish === false) next.autoPublish = false

        blog.autopilot = next
        blog.lastEditTime = Date.now()
        await updateBlog(blog)

        console.log(`Updated autopilot on ${blog.name}:`)
        Object.entries(next).forEach(([k, v]) => console.log(`  ${k}: ${v}`))
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs run-autopilot <blogIdOrName>
  command
    .command('run-autopilot <blogIdOrName>')
    .description('manually trigger the autopilot for a blog (picks top topic idea, generates article)')
    .option('--dry-run', 'just show which topic idea would be picked, do not generate')
    .action(async (blogIdOrName, options) => {
      try {
        await ensureLoggedIn()

        const blog = await getBlog(blogIdOrName)
        if (!blog) {
          console.log('Blog not found')
          return
        }

        console.log(`Running autopilot for ${blog.name}...`)
        const result = await runAutopilotClient(blog._id, { dryRun: Boolean(options.dryRun) })

        if (result.status === 'skipped') {
          console.log(`Skipped: ${result.reason}`)
          if (result.message) console.log(result.message)
          return
        }
        if (result.status === 'dry_run') {
          console.log(`Would pick: [${result.picked.score}/10] ${result.picked.title}`)
          console.log(`  angle: ${result.picked.angle || '(none)'}`)
          console.log(`  locale: ${result.locale}, autoPublish: ${result.autoPublish}`)
          return
        }
        console.log('Generated:')
        console.log(`  picked: [${result.picked.score}/10] ${result.picked.title}`)
        console.log(`  article: ${result.article.title}`)
        console.log(`  url: ${result.article.url}`)
        console.log(`  id: ${result.article._id}`)
        console.log(`  published: ${result.article.published}`)
        console.log(`  words: ${result.article.wordCount}`)
        if (result.article.coverUrl) console.log(`  cover: ${result.article.coverUrl}`)
      } catch (error) {
        console.log('error', error)
      }
    })

  // polyblog blogs set-topic-sources <blogIdOrName>
  command
    .command('set-topic-sources <blogIdOrName>')
    .description('configure the Reddit + RSS sources used by topics refresh and the article generator')
    .option('--reddit <names>', 'comma-separated subreddit names (replaces the current list)')
    .option('--rss <urls>', 'comma-separated RSS/Atom feed URLs (replaces the current list)')
    .option('--clear', 'remove the topicSources field entirely')
    .action(async (blogIdOrName, options) => {
      try {
        await ensureLoggedIn()

        const blog = await getBlog(blogIdOrName)
        if (!blog) {
          console.log('Blog not found')
          return
        }

        if (options.clear) {
          delete blog.topicSources
          console.log(`Clearing topicSources on ${blog.name}`)
        } else {
          if (!options.reddit && !options.rss) {
            console.log('Pass --reddit a,b,c or --rss "url1,url2" (or --clear to wipe)')
            console.log('Current topicSources:', blog.topicSources || '(none)')
            return
          }
          const next = { ...(blog.topicSources || {}) }
          if (options.reddit) {
            next.reddit = options.reddit.split(',').map(s => s.trim()).filter(Boolean)
          }
          if (options.rss) {
            next.rss = options.rss.split(',').map(s => s.trim()).filter(Boolean)
          }
          blog.topicSources = next
          console.log(`Setting topicSources on ${blog.name}:`)
          console.log(`  reddit: ${(next.reddit || []).join(', ') || '(none)'}`)
          console.log(`  rss:    ${(next.rss || []).join(', ') || '(none)'}`)
        }

        blog.lastEditTime = Date.now()
        await updateBlog(blog)
        console.log('Done.')
      } catch (error) {
        console.log('error', error)
      }
    })

  return command
}

module.exports = blogsCommand
