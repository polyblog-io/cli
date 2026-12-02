/* Copyright 2013 - 2024 Waiterio LLC */
import fs from 'node:fs'
import path from 'node:path'
import { inspect } from 'node:util'

import { fail, printJson, withJson } from '@monorepool/agentfirst/output.js'
import addBlog from '@polyblog/client/addBlog.js'
import getBlog from '@polyblog/client/getBlog.js'
import getBlogs from '@polyblog/client/getBlogs.js'
import runAutopilotClient from '@polyblog/client/runAutopilot.js'
import updateBlog from '@polyblog/client/updateBlog.js'
import updateBlogCover from '@polyblog/client/updateBlogCover.js'
import commander from 'commander'
import OpenAI from 'openai'

import ensureAuth from './ensureAuth.js'

function blogsCommand() {
  const command = new commander.Command('blogs')
  command.description('manage blogs')

  // polyblog blogs list
  withJson(command.command('list').description('list blogs')).action(
    async options => {
      try {
        await ensureAuth()

        const blogs = await getBlogs()

        if (options.json) {
          printJson(blogs)
        } else if (blogs.length === 0) {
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
        fail(error, { json: options.json })
      }
    },
  )

  // polyblog blogs get [blogIdOrName]
  withJson(
    command
      .command('get [blogIdOrName]')
      .description('get blogs (raw JSON), or a single blog by id or name'),
  ).action(async (blogIdOrName, options) => {
    try {
      await ensureAuth()

      if (blogIdOrName) {
        const blog = await getBlog(blogIdOrName)

        if (blog) {
          if (options.json) {
            printJson(blog)
          } else {
            console.log(inspect(blog, { colors: true, depth: null }))
          }
        } else {
          fail(new Error('Blog not found'), { json: options.json })
        }
      } else {
        const blogs = await getBlogs()
        if (options.json) {
          printJson(blogs)
        } else {
          console.log(inspect(blogs, { colors: true, depth: null }))
        }
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs read <blogIdOrName>
  withJson(
    command
      .command('read <blogIdOrName>')
      .description('read a blog formatted for the terminal'),
  ).action(async (blogIdOrName, options) => {
    try {
      await ensureAuth()

      const blog = await getBlog(blogIdOrName)

      if (!blog) {
        fail(new Error('Blog not found'), { json: options.json })

        return
      }

      if (options.json) {
        printJson(blog)

        return
      }

      const dim = text => `\x1b[2m${text}\x1b[0m`
      const bold = text => `\x1b[1m${text}\x1b[0m`
      const cyan = text => `\x1b[36m${text}\x1b[0m`

      console.log()
      const name = blog.name || blog._id
      console.log(bold(name))
      const meta = [blog._id]
      if (blog.domain) {
        meta.push(blog.domain)
      }
      console.log(dim(meta.join('  ·  ')))
      console.log()

      const fields = []
      if (blog.organizationId) {
        fields.push(`${cyan('organizationId')}  ${blog.organizationId}`)
      }
      if (blog.domain) {
        fields.push(`${cyan('domain')}  ${blog.domain}`)
      }
      if (blog.locales?.length) {
        fields.push(`${cyan('locales')}  ${blog.locales.join(', ')}`)
      }
      if (blog.coverUrl) {
        fields.push(`${cyan('coverUrl')}  ${blog.coverUrl}`)
      }
      if (blog.creationTime) {
        fields.push(`${cyan('created')}  ${blog.creationTime}`)
      }
      if (blog.lastEditTime) {
        fields.push(`${cyan('edited')}   ${blog.lastEditTime}`)
      }
      if (blog.minimumWordsPerArticle != null) {
        fields.push(
          `${cyan('minimumWordsPerArticle')}  ${blog.minimumWordsPerArticle}`,
        )
      }
      if (blog.minimumImagesPerArticle != null) {
        fields.push(
          `${cyan('minimumImagesPerArticle')}  ${blog.minimumImagesPerArticle}`,
        )
      }
      if (blog.minimumInternalLinksPerArticle != null) {
        fields.push(
          `${cyan('minimumInternalLinksPerArticle')}  ${blog.minimumInternalLinksPerArticle}`,
        )
      }

      if (fields.length > 0) {
        fields.forEach(line => console.log(line))
      }

      console.log()
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs update-cover <blogIdOrName> <filePath>
  withJson(
    command
      .command('update-cover <blogIdOrName> <filePath>')
      .description('upload a cover image for a blog'),
  ).action(async (blogIdOrName, filePath, options) => {
    try {
      await ensureAuth()

      const blog = await getBlog(blogIdOrName)

      if (!blog) {
        fail(new Error('Blog not found'), { json: options.json })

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

      if (!options.json) {
        console.log('Uploading...')
      }

      const { coverUrl } = await updateBlogCover(blog._id, dataUrl)

      if (options.json) {
        printJson({ ok: true, id: blog._id, coverUrl })
      } else {
        console.log(`Cover URL: ${coverUrl}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs generate-cover <blogIdOrName>
  withJson(
    command
      .command('generate-cover <blogIdOrName>')
      .description('generate an AI cover image for a blog')
      .option('--prompt [prompt]', 'custom prompt for image generation'),
  ).action(async (blogIdOrName, options) => {
    try {
      await ensureAuth()

      const blog = await getBlog(blogIdOrName)

      if (!blog) {
        fail(new Error('Blog not found'), { json: options.json })

        return
      }

      let prompt = options.prompt
      if (!prompt) {
        let name = blog.name || ''
        prompt = `Create a professional blog cover image for a blog named "${name}". The image should be visually appealing, relevant to the topic, and suitable as a blog header image. Do not include any text in the image.`
      }
      prompt = prompt.slice(0, 4000)

      if (!options.json) {
        console.log('Generating cover...')
      }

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

      if (!options.json) {
        console.log('Uploading...')
      }

      const { coverUrl } = await updateBlogCover(blog._id, dataUrl)

      if (options.json) {
        printJson({ ok: true, id: blog._id, coverUrl })
      } else {
        console.log(`Cover URL: ${coverUrl}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs create <name>
  withJson(
    command.command('create <name>').description('create a new blog'),
  ).action(async (name, options) => {
    try {
      await ensureAuth()

      const blog = await addBlog({ name })

      if (options.json) {
        printJson({ ok: true, id: blog._id, name: blog.name || name })
      } else {
        console.log(`Created blog: ${blog.name || name} (${blog._id})`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs update <blogIdOrName> --color-primary <hex> ...
  withJson(
    command
      .command('update <blogIdOrName>')
      .description('update blog configuration and branding')
      .option('--custom-domain <domain>', 'set the public custom domain')
      .option('--default-locale <locale>', 'set the default locale')
      .option('--locales <locales>', 'set comma-separated supported locales')
      .option('--subpath <subpath>', 'set the blog URL subpath')
      .option('--articles-format <format>', 'set markdown or html articles')
      .option('--favicon-url <url>', 'set the favicon URL')
      .option('--logo <url>', 'set the logo URL')
      .option('--color-primary <hex>', 'set the primary brand color')
      .option('--color-secondary <hex>', 'set the secondary brand color'),
  ).action(async (blogIdOrName, options) => {
    try {
      await ensureAuth()

      const blog = await getBlog(blogIdOrName)
      if (!blog) {
        fail(new Error('Blog not found'), { json: options.json })
        return
      }

      const updates = {}
      const optionFields = {
        articlesFormat: 'articlesFormat',
        colorPrimary: 'colorPrimary',
        colorSecondary: 'colorSecondary',
        customDomain: 'customDomain',
        defaultLocale: 'defaultLocale',
        faviconUrl: 'faviconUrl',
        logo: 'logo',
        subpath: 'subpath',
      }
      Object.entries(optionFields).forEach(([option, field]) => {
        if (options[option] !== undefined) {
          updates[field] = options[option]
        }
      })
      if (options.locales !== undefined) {
        updates.locales = options.locales
          .split(',')
          .map(locale => locale.trim())
          .filter(Boolean)
      }

      if (Object.keys(updates).length === 0) {
        fail(new Error('No blog updates specified'), { json: options.json })
        return
      }

      const updatedBlog = await updateBlog({
        ...blog,
        ...updates,
        lastEditTime: new Date().toISOString(),
      })

      if (options.json) {
        printJson({ ok: true, id: updatedBlog._id || blog._id })
      } else {
        console.log(`Updated blog: ${updatedBlog.name || blog.name}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs set-autopilot <blogIdOrName>
  withJson(
    command
      .command('set-autopilot <blogIdOrName>')
      .description(
        'configure the daily/weekly/monthly autopilot that publishes one article per tick',
      )
      .option('--enabled', 'enable autopilot')
      .option('--disabled', 'disable autopilot')
      .option('--cadence <cadence>', 'one of: daily, weekly, monthly')
      .option('--hour <hour>', 'hour of day in UTC (0-23)')
      .option('--day-of-week <dow>', 'for weekly cadence: 0=Sun ... 6=Sat')
      .option('--day-of-month <dom>', 'for monthly cadence: 1-28')
      .option(
        '--locale <locale>',
        'locale to publish in (defaults to blog defaultLocale)',
      )
      .option(
        '--auto-publish',
        'publish immediately instead of saving as draft',
      )
      .option('--no-auto-publish', 'always save as draft (default)'),
  ).action(async (blogIdOrName, options) => {
    try {
      await ensureAuth()

      const blog = await getBlog(blogIdOrName)
      if (!blog) {
        fail(new Error('Blog not found'), { json: options.json })
        return
      }

      const next = { ...(blog.autopilot || {}) }
      if (options.enabled) {
        next.enabled = true
      }
      if (options.disabled) {
        next.enabled = false
      }
      if (options.cadence) {
        if (!['daily', 'weekly', 'monthly'].includes(options.cadence)) {
          fail(new Error('--cadence must be one of: daily, weekly, monthly'), {
            json: options.json,
          })
          return
        }
        next.cadence = options.cadence
      }
      if (options.hour !== undefined) {
        const h = Number(options.hour)
        if (!Number.isInteger(h) || h < 0 || h > 23) {
          fail(new Error('--hour must be an integer 0-23 (UTC)'), {
            json: options.json,
          })
          return
        }
        next.hourUtc = h
      }
      if (options.dayOfWeek !== undefined) {
        const d = Number(options.dayOfWeek)
        if (!Number.isInteger(d) || d < 0 || d > 6) {
          fail(new Error('--day-of-week must be an integer 0-6 (0=Sun)'), {
            json: options.json,
          })
          return
        }
        next.dayOfWeek = d
      }
      if (options.dayOfMonth !== undefined) {
        const d = Number(options.dayOfMonth)
        if (!Number.isInteger(d) || d < 1 || d > 28) {
          fail(new Error('--day-of-month must be an integer 1-28'), {
            json: options.json,
          })
          return
        }
        next.dayOfMonth = d
      }
      if (options.locale) {
        next.locale = options.locale
      }
      if (options.autoPublish === true) {
        next.autoPublish = true
      }
      if (options.autoPublish === false) {
        next.autoPublish = false
      }

      blog.autopilot = next
      blog.lastEditTime = new Date().toISOString()
      await updateBlog(blog)

      if (options.json) {
        printJson({ ok: true, id: blog._id, autopilot: next })
      } else {
        console.log(`Updated autopilot on ${blog.name}:`)
        Object.entries(next).forEach(([k, v]) => console.log(`  ${k}: ${v}`))
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs run-autopilot <blogIdOrName>
  withJson(
    command
      .command('run-autopilot <blogIdOrName>')
      .description(
        'manually trigger the autopilot for a blog (picks top topic idea, generates article)',
      )
      .option(
        '--dry-run',
        'just show which topic idea would be picked, do not generate',
      ),
  ).action(async (blogIdOrName, options) => {
    try {
      await ensureAuth()

      const blog = await getBlog(blogIdOrName)
      if (!blog) {
        fail(new Error('Blog not found'), { json: options.json })
        return
      }

      if (!options.json) {
        console.log(`Running autopilot for ${blog.name}...`)
      }
      const result = await runAutopilotClient(blog._id, {
        dryRun: Boolean(options.dryRun),
      })

      if (options.json) {
        printJson({ ok: true, ...result })
        return
      }

      if (result.status === 'skipped') {
        console.log(`Skipped: ${result.reason}`)
        if (result.message) {
          console.log(result.message)
        }
        return
      }
      if (result.status === 'dry_run') {
        console.log(
          `Would pick: [${result.picked.score}/10] ${result.picked.title}`,
        )
        console.log(`  angle: ${result.picked.angle || '(none)'}`)
        console.log(
          `  locale: ${result.locale}, autoPublish: ${result.autoPublish}`,
        )
        return
      }
      console.log('Generated:')
      console.log(
        `  picked: [${result.picked.score}/10] ${result.picked.title}`,
      )
      console.log(`  article: ${result.article.title}`)
      console.log(`  url: ${result.article.url}`)
      console.log(`  id: ${result.article._id}`)
      console.log(`  published: ${result.article.published}`)
      console.log(`  words: ${result.article.wordCount}`)
      if (result.article.coverUrl) {
        console.log(`  cover: ${result.article.coverUrl}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog blogs set-topic-sources <blogIdOrName>
  withJson(
    command
      .command('set-topic-sources <blogIdOrName>')
      .description(
        'configure the Reddit + RSS sources used by topics refresh and the article generator',
      )
      .option(
        '--reddit <names>',
        'comma-separated subreddit names (replaces the current list)',
      )
      .option(
        '--rss <urls>',
        'comma-separated RSS/Atom feed URLs (replaces the current list)',
      )
      .option('--clear', 'remove the topicSources field entirely'),
  ).action(async (blogIdOrName, options) => {
    try {
      await ensureAuth()

      const blog = await getBlog(blogIdOrName)
      if (!blog) {
        fail(new Error('Blog not found'), { json: options.json })
        return
      }

      if (options.clear) {
        delete blog.topicSources
        if (!options.json) {
          console.log(`Clearing topicSources on ${blog.name}`)
        }
      } else {
        if (!options.reddit && !options.rss) {
          fail(
            new Error(
              'Pass --reddit a,b,c or --rss "url1,url2" (or --clear to wipe)',
            ),
            { json: options.json },
          )
          return
        }
        const next = { ...(blog.topicSources || {}) }
        if (options.reddit) {
          next.reddit = options.reddit
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
        }
        if (options.rss) {
          next.rss = options.rss
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
        }
        blog.topicSources = next
        if (!options.json) {
          console.log(`Setting topicSources on ${blog.name}:`)
          console.log(`  reddit: ${(next.reddit || []).join(', ') || '(none)'}`)
          console.log(`  rss:    ${(next.rss || []).join(', ') || '(none)'}`)
        }
      }

      blog.lastEditTime = new Date().toISOString()
      await updateBlog(blog)

      if (options.json) {
        printJson({
          ok: true,
          id: blog._id,
          topicSources: blog.topicSources || null,
        })
      } else {
        console.log('Done.')
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  return command
}

export default blogsCommand
