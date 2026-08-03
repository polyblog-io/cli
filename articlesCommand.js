/* Copyright 2013 - 2024 Waiterio LLC */
const fs = require('node:fs')
const { inspect } = require('node:util')
const commander = require('commander')
const inquirer = require('inquirer')
const { withJson, printJson, fail } = require('@monorepool/agentfirst/output.js')
const uuid = require('@monorepool/shared/uuid.js').default
const ensureAuth = require('./ensureAuth.js')
const getConfig = require('./getConfig.js')
const getArticle = require('@polyblog/client/getArticle.js').default
const getArticles = require('@polyblog/client/getArticles.js').default
const addOrUpdateArticle = require('@polyblog/client/addOrUpdateArticle.js').default
const updateArticleCover = require('@polyblog/client/updateArticleCover.js').default
const deleteArticle = require('@polyblog/client/deleteArticle.js').default
const addImage = require('@polyblog/client/addImage.js').default
const generateArticle = require('@polyblog/client/generateArticle.js').default
const OpenAI = require('openai').default

function stripHtml(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<\/?ol>/gi, '')
    .replace(/<\/?ul>/gi, '')
    .replace(/<li>/gi, '  - ')
    .replace(/<video[^>]*>.*?<\/video>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function fetchArticle(idOrSlug, options) {
  let article

  try {
    const originalError = console.error
    console.error = () => {}
    try {
      article = await getArticle(idOrSlug)
    } finally {
      console.error = originalError
    }
  } catch {
    // API slug lookup may not work, fall back to list
  }

  if (!article && options.locale) {
    const config = getConfig()
    const blogId = config?.blogId
    const parameters = {}
    if (blogId) parameters.blogId = blogId
    if (options.locale) parameters.locale = options.locale
    const articles = await getArticles(parameters)
    article = articles.find(a => a.slug === idOrSlug)
  }

  return article
}

function articlesCommand() {
  const command = new commander.Command('articles')
  command.description('manage articles')

  // polyblog articles list
  withJson(
    command
      .command('list')
      .description('list articles')
      .option('--blogId [blogId]', 'blog id')
      .option('-l, --locale [locale]', 'filter by locale')
      .option('-s, --slug [slug]', 'filter by slug')
      .option('--published [published]', 'filter by published status')
      .option('-n, --limit [limit]', 'limit number of results'),
  ).action(async options => {
    try {
      await ensureAuth()

      const config = getConfig()
      const blogId = options.blogId || config?.blogId

      const parameters = {}
      if (blogId) parameters.blogId = blogId
      if (options.locale) parameters.locale = options.locale
      if (options.published) parameters.published = options.published
      if (options.limit) parameters.limit = options.limit

      let articles = await getArticles(parameters)

      if (options.slug) {
        articles = articles.filter(article => article.slug === options.slug)
      }

      if (!options.limit) {
        articles = articles.slice(0, 10)
      }

      if (options.json) {
        printJson(articles)
      } else if (articles.length === 0) {
        console.log('No articles found')
      } else {
        console.log(`Found ${articles.length} article(s):`)
        articles.forEach((article, index) => {
          const locale = article.locale ? ` [${article.locale}]` : ''
          console.log(`${index + 1}. ${article.title || article._id}${locale} (${article._id})`)
        })
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles get [idOrSlug]
  withJson(
    command
      .command('get [idOrSlug]')
      .description('get articles (raw JSON), or a single article by id or slug')
      .option('--blogId [blogId]', 'blog id')
      .option('-l, --locale [locale]', 'filter by locale')
      .option('-s, --slug [slug]', 'filter by slug')
      .option('--published [published]', 'filter by published status')
      .option('-n, --limit [limit]', 'limit number of results'),
  ).action(async (idOrSlug, options) => {
    try {
      await ensureAuth()

      if (idOrSlug) {
        const article = await fetchArticle(idOrSlug, options)

        if (article) {
          if (options.json) {
            printJson(article)
          } else {
            console.log(inspect(article, { colors: true, depth: null }))
          }
        } else {
          fail(new Error('Article not found'), { json: options.json })
        }
      } else {
        const config = getConfig()
        const blogId = options.blogId || config?.blogId
        const parameters = { limit: options.limit || 10 }
        if (blogId) parameters.blogId = blogId
        if (options.locale) parameters.locale = options.locale
        if (options.published) parameters.published = options.published
        let articles = await getArticles(parameters)
        if (options.slug) {
          articles = articles.filter(article => article.slug === options.slug)
        }
        if (options.json) {
          printJson(articles)
        } else {
          console.log(inspect(articles, { colors: true, depth: null }))
        }
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles read <idOrSlug>
  withJson(
    command
      .command('read <idOrSlug>')
      .description('read an article formatted for the terminal')
      .option('-l, --locale [locale]', 'locale for slug lookup'),
  ).action(async (idOrSlug, options) => {
    try {
      await ensureAuth()

      const article = await fetchArticle(idOrSlug, options)

      if (!article) {
        fail(new Error('Article not found'), { json: options.json })

        return
      }

      if (options.json) {
        printJson(article)

        return
      }

      const dim = text => `\x1b[2m${text}\x1b[0m`
      const bold = text => `\x1b[1m${text}\x1b[0m`
      const cyan = text => `\x1b[36m${text}\x1b[0m`

      console.log()
      console.log(bold(article.title))
      const subtitle = [article.locale, article.slug, article._id].filter(Boolean)
      console.log(dim(subtitle.join('  ·  ')))
      console.log()

      if (article.description) {
        console.log(article.description)
        console.log()
      }

      if (article.content) {
        console.log(stripHtml(article.content))
        console.log()
      }

      const meta = []
      if (article.author) meta.push(`${cyan('author')}  ${article.author}`)
      if (article.blog) meta.push(`${cyan('blog')}  ${article.blog}`)
      if (article.blogId) meta.push(`${cyan('blogId')}  ${article.blogId}`)
      if (article.categories?.length) meta.push(`${cyan('categories')}  ${article.categories.join(', ')}`)
      if (article.published != null) meta.push(`${cyan('published')}  ${article.published}`)
      if (article.coverUrl) meta.push(`${cyan('coverUrl')}  ${article.coverUrl}`)
      if (article.originalArticleId) meta.push(`${cyan('originalArticleId')}  ${article.originalArticleId}`)
      if (article.translationStatus) meta.push(`${cyan('translationStatus')}  ${article.translationStatus}`)
      if (article.translator) meta.push(`${cyan('translator')}  ${article.translator}`)
      if (article.googleTranslate) meta.push(`${cyan('googleTranslate')}  true`)
      if (article.creationTime) meta.push(`${cyan('created')}  ${article.creationTime}`)
      if (article.lastEditTime) meta.push(`${cyan('edited')}   ${article.lastEditTime}`)

      if (meta.length > 0) {
        console.log(dim('---'))
        meta.forEach(line => console.log(line))
      }

      console.log()
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles add
  withJson(
    command
      .command('add')
      .description('add a new article')
      .option('--title [title]', 'article title')
      .option('--content [content]', 'article content')
      .option('--blogId [blogId]', 'blog id')
      .option('-l, --locale [locale]', 'article locale')
      .option('--format [format]', 'article format (markdown or html)')
      .option('--slug [slug]', 'article slug')
      .option('--description [description]', 'article description')
      .option('--published', 'publish the article')
      .option('--author [author]', 'article author')
      .option('--categories [categories]', 'comma-separated categories'),
  ).action(async options => {
    try {
      await ensureAuth()

      const config = getConfig()

      const answers = await inquirer.prompt([
        {
          name: 'title',
          message: 'Article title:',
          when: !options.title,
        },
        {
          name: 'content',
          message: 'Article content:',
          when: !options.content,
        },
        {
          name: 'blogId',
          message: 'Blog ID:',
          when: !options.blogId && !config?.blogId,
        },
      ])

      const title = options.title || answers.title
      const content = options.content || answers.content
      const blogId = options.blogId || config?.blogId || answers.blogId
      const locale = options.locale || config?.locale

      const _id = uuid()
      const creationTime = new Date().toISOString()
      const articleData = {
        _id,
        originalArticleId: _id,
        creationTime,
        lastEditTime: creationTime,
        lastRewriteTime: creationTime,
        title,
        content,
        blogId,
      }
      if (locale) articleData.locale = locale
      if (options.format) articleData.format = options.format
      if (options.slug) articleData.slug = options.slug
      if (options.description) articleData.description = options.description
      if (options.published) articleData.published = true
      if (options.author) articleData.author = options.author
      if (options.categories) articleData.categories = options.categories.split(',').map(c => c.trim())

      const article = await addOrUpdateArticle(articleData)

      if (options.json) {
        printJson({ ok: true, id: article._id, title: article.title })
      } else {
        console.log('Article added successfully')
        console.log(`ID: ${article._id}`)
        console.log(`Title: ${article.title}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles update <idOrSlug>
  withJson(
    command
      .command('update <idOrSlug>')
      .description('update an existing article — preserves fields not passed as flags')
      .option('-l, --locale [locale]', 'locale for slug lookup')
      .option('--title [title]', 'new title')
      .option('--content [content]', 'new content (inline string)')
      .option('--content-file [path]', 'path to a file whose contents become the new article content')
      .option('--description [description]', 'new description')
      .option('--slug [slug]', 'new slug')
      .option('--format [format]', 'content format (markdown or html)')
      .option('--author [author]', 'new author')
      .option('--categories [categories]', 'comma-separated categories (overwrites existing)')
      .option('--published [published]', 'published flag (true/false)'),
  ).action(async (idOrSlug, options) => {
    try {
      await ensureAuth()

      const existing = await fetchArticle(idOrSlug, options)
      if (!existing) {
        fail(new Error('Article not found'), { json: options.json })
        return
      }

      let content = options.content
      if (options.contentFile) {
        content = fs.readFileSync(options.contentFile, 'utf8')
      }

      const nowIso = new Date().toISOString()
      const updated = { ...existing, lastEditTime: nowIso, lastRewriteTime: nowIso }
      if (options.title !== undefined) updated.title = options.title
      if (content !== undefined) updated.content = content
      if (options.description !== undefined) updated.description = options.description
      if (options.slug !== undefined) updated.slug = options.slug
      if (options.format !== undefined) updated.format = options.format
      if (options.author !== undefined) updated.author = options.author
      if (options.categories !== undefined) {
        updated.categories = options.categories.split(',').map(c => c.trim())
      }
      if (options.published !== undefined) {
        updated.published = options.published === 'true' || options.published === true
      }

      const result = await addOrUpdateArticle(updated)

      if (options.json) {
        printJson({
          ok: true,
          id: result._id || updated._id,
          title: result.title || updated.title,
          lastEditTime: result.lastEditTime || nowIso,
        })
      } else {
        console.log('Article updated successfully')
        console.log(`ID: ${result._id || updated._id}`)
        console.log(`Title: ${result.title || updated.title}`)
        console.log(`Last edit: ${result.lastEditTime || nowIso}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles delete <articleId>
  withJson(
    command
      .command('delete <articleId>')
      .description('delete an article by id'),
  ).action(async (articleId, options) => {
    try {
      await ensureAuth()

      await deleteArticle(articleId)

      if (options.json) {
        printJson({ ok: true, id: articleId })
      } else {
        console.log(`Article ${articleId} deleted`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles generate-image
  withJson(
    command
      .command('generate-image')
      .description('generate an AI image for article content')
      .option('--prompt [prompt]', 'prompt for image generation')
      .option('--slug [slug]', 'slug for the image filename'),
  ).action(async options => {
    try {
      await ensureAuth()

      const prompt = (options.prompt || 'A professional blog illustration').slice(0, 4000)
      const slug = options.slug || 'article-image'

      if (!options.json) console.log('Generating image...')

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

      if (!options.json) console.log('Uploading...')

      const { url } = await addImage({ file: dataUrl, slug, template: 'article-image' })

      if (options.json) {
        printJson({ ok: true, url })
      } else {
        console.log(`Image URL: ${url}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles generate-cover <articleId>
  withJson(
    command
      .command('generate-cover <articleId>')
      .description('generate an AI cover image for an article')
      .option('--prompt [prompt]', 'custom prompt for image generation'),
  ).action(async (articleId, options) => {
    try {
      await ensureAuth()

      const article = await getArticle(articleId)

      if (!article) {
        fail(new Error('Article not found'), { json: options.json })

        return
      }

      let prompt = options.prompt
      if (!prompt) {
        let title = article.title || ''
        let description = article.description || ''
        prompt = `Create a professional blog cover image for an article titled "${title}". ${description}. The image should be visually appealing, relevant to the topic, and suitable as a blog header image. Do not include any text in the image.`
      }
      prompt = prompt.slice(0, 4000)

      if (!options.json) console.log('Generating cover...')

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

      if (!options.json) console.log('Uploading...')

      const { coverUrl } = await updateArticleCover(articleId, dataUrl)

      if (options.json) {
        printJson({ ok: true, id: articleId, coverUrl })
      } else {
        console.log(`Cover URL: ${coverUrl}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog articles generate
  withJson(
    command
      .command('generate')
      .description('generate a full SEO article (LLM + sitemap-validated internal links + images) and save it')
      .option('--topic <title>', 'topic title (skip if using --topic-id)')
      .option('--angle <angle>', 'optional one-line angle for the article')
      .option('--topic-id <id>', 'use a saved topic idea instead of --topic')
      .option('--locale <locale>', 'locale (defaults to blog defaultLocale)')
      .option('--auto-publish', 'publish immediately (default: save as draft)')
      .option('--no-images', 'skip image generation (faster, draft-only)')
      .option('--no-persist', 'do not save, just return the draft (for inspection)')
      .option('--blog-id <id>', 'blog id (defaults to polyblog.json)'),
  ).action(async options => {
    try {
      await ensureAuth()

      const config = getConfig() || {}
      const blogId = options.blogId || config.blogId
      if (!blogId) {
        fail(
          new Error('Missing blogId. Run from a directory with polyblog.json or pass --blog-id'),
          { json: options.json },
        )
        return
      }
      if (!options.topic && !options.topicId) {
        fail(new Error('Pass --topic "<title>" or --topic-id <id>'), {
          json: options.json,
        })
        return
      }

      const body = { blogId }
      if (options.topicId) body.topicIdeaId = options.topicId
      else body.topic = { title: options.topic, angle: options.angle || '' }
      if (options.locale) body.locale = options.locale
      if (options.autoPublish) body.autoPublish = true
      if (options.images === false) body.generateImages = false
      if (options.persist === false) body.persist = false

      if (!options.json) console.log(`Generating article for blog ${blogId}...`)
      const t0 = Date.now()
      const result = await generateArticle(body)
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1)

      if (options.json) {
        printJson({
          ok: true,
          id: result.articleId,
          title: result.title,
          slug: result.slug,
          url: result.articleUrl,
          coverUrl: result.coverUrl,
          wordCount: result.stats.wordCount,
        })

        return
      }

      console.log()
      console.log(`Done in ${elapsed}s`)
      console.log(`Title:       ${result.title}`)
      console.log(`Slug:        ${result.slug}`)
      console.log(`Description: ${result.description}`)
      console.log(`Word count:  ${result.stats.wordCount} (min ${result.stats.meetsMinWords ? 'met' : 'NOT met'})`)
      console.log(`Internal links: ${result.stats.keptLinks.length} kept, ${result.stats.droppedLinks.length} dropped`)
      if (result.inlineImages?.length) {
        console.log(`Inline images: ${result.inlineImages.length}`)
      }
      if (result.coverUrl) {
        console.log(`Cover:       ${result.coverUrl}`)
      }
      if (result.articleId) {
        console.log(`Article ID:  ${result.articleId}`)
      }
      if (result.articleUrl) {
        console.log(`URL:         ${result.articleUrl}`)
      }
      if (result.stats.retries) {
        console.log(`(retried ${result.stats.retries}x for length)`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  return command
}

module.exports = articlesCommand
