/* Copyright 2013 - 2024 Waiterio LLC */

import { fail, printJson, withJson } from '@monorepool/agentfirst/output.js'
import getTopicIdeas from '@polyblog/client/getTopicIdeas.js'
import refreshTopics from '@polyblog/client/refreshTopics.js'
import updateTopicIdea from '@polyblog/client/updateTopicIdea.js'
import commander from 'commander'

import ensureAuth from './ensureAuth.js'
import getConfig from './getConfig.js'
import getTopicSources from './getTopicSources.js'

function bold(text) {
  return `\x1b[1m${text}\x1b[0m`
}
function dim(text) {
  return `\x1b[2m${text}\x1b[0m`
}
function cyan(text) {
  return `\x1b[36m${text}\x1b[0m`
}
function yellow(text) {
  return `\x1b[33m${text}\x1b[0m`
}

function getScoreColor(score) {
  if (score >= 8) {
    return '\x1b[32m'
  }
  if (score >= 6) {
    return '\x1b[33m'
  }
  return '\x1b[37m'
}

function formatTopic(topic, index) {
  const idx = index != null ? `${index + 1}. ` : ''
  const scoreColor = getScoreColor(topic.score)
  const score = `${scoreColor}[${topic.score}/10]\x1b[0m`
  const status =
    topic.status && topic.status !== 'new'
      ? ` ${yellow(`(${topic.status})`)}`
      : ''
  console.log(`${idx}${score} ${bold(topic.title)}${status}`)
  console.log(
    `   ${dim(`${topic.source} · ${topic.sourceId} · ${topic.publishedAt}`)}`,
  )
  if (topic.angle) {
    console.log(`   ${cyan('angle')}  ${topic.angle}`)
  }
  if (topic.reasoning) {
    console.log(`   ${cyan('why')}    ${topic.reasoning}`)
  }
  console.log(`   ${dim(topic.url)}`)
  console.log(`   ${dim(`id: ${topic._id}`)}`)
}

function topicsCommand() {
  const command = new commander.Command('topics')
  command.description('discover blog article ideas from Reddit + RSS')

  // polyblog topics refresh
  withJson(
    command
      .command('refresh')
      .description(
        'fetch new candidates from configured sources, score and dedupe',
      )
      .option('--since-hours <hours>', 'lookback window in hours', '168')
      .option('--limit-per-source <n>', 'max items fetched per source', '25')
      .option(
        '--per-source-cap <n>',
        'max candidates scored per source (default: no cap)',
      )
      .option('--min-score <n>', 'minimum LLM score to keep (0-10)', '5')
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

      const sources = getTopicSources()
      const body = {
        blogId,
        sinceHours: Number(options.sinceHours),
        limitPerSource: Number(options.limitPerSource),
        minScore: Number(options.minScore),
      }
      if (sources) {
        if (sources.audience) {
          body.audience = sources.audience
        }
        if (sources.reddit || sources.rss) {
          body.sources = { reddit: sources.reddit, rss: sources.rss }
        }
        if (!options.json) {
          console.log(
            `Refreshing topics for blog ${blogId} (sources from local topicSources.json)...`,
          )
        }
      } else if (!options.json) {
        console.log(
          `Refreshing topics for blog ${blogId} (audience + sources read from the blog doc)...`,
        )
      }
      if (options.perSourceCap) {
        body.perSourceCap = Number(options.perSourceCap)
      }

      const result = await refreshTopics(body)

      if (options.json) {
        printJson({ ok: true, ...result })
        return
      }

      console.log()
      console.log(`Fetched: ${result.fetched}`)
      console.log(`New candidates (after dedupe): ${result.newCandidates}`)
      console.log(
        `Skipped duplicates: ${result.skipped.duplicate}, already published: ${result.skipped.alreadyPublished}`,
      )
      if (
        result.scoredCount != null &&
        result.scoredCount !== result.newCandidates
      ) {
        console.log(`Scored (after per-source cap): ${result.scoredCount}`)
      }
      console.log(`Saved (score >= ${options.minScore}): ${result.saved}`)
      if (result.errors?.length) {
        console.log(yellow(`${result.errors.length} source error(s):`))
        result.errors.forEach(e => console.log(`  - ${e.source}: ${e.message}`))
      }
      console.log()

      if (result.topicIdeas?.length) {
        console.log(bold('Top new ideas:'))
        console.log()
        result.topicIdeas.forEach((t, i) => {
          formatTopic(t, i)
          console.log()
        })
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog topics list
  withJson(
    command
      .command('list')
      .description('list saved topic ideas')
      .option('--status <status>', 'filter by status (new|dismissed|used)')
      .option('--min-score <n>', 'minimum score', '0')
      .option('--limit <n>', 'max results', '20')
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

      const parameters = { blogId, limit: options.limit }
      if (options.status) {
        parameters.status = options.status
      }
      if (options.minScore && options.minScore !== '0') {
        parameters.minScore = options.minScore
      }

      const { topicIdeas } = await getTopicIdeas(parameters)

      if (options.json) {
        printJson(topicIdeas || [])
        return
      }

      if (!topicIdeas || topicIdeas.length === 0) {
        console.log(
          'No topic ideas found. Try `polyblog topics refresh` first.',
        )
        return
      }

      console.log(`Found ${topicIdeas.length} topic idea(s):`)
      console.log()
      topicIdeas.forEach((t, i) => {
        formatTopic(t, i)
        console.log()
      })
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog topics dismiss <id>
  withJson(
    command
      .command('dismiss <id>')
      .description('mark a topic idea as dismissed'),
  ).action(async (id, options) => {
    try {
      await ensureAuth()
      const { topicIdea } = await updateTopicIdea(id, { status: 'dismissed' })
      if (options.json) {
        printJson({ ok: true, id, status: 'dismissed', title: topicIdea.title })
      } else {
        console.log(`Dismissed: ${topicIdea.title}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  // polyblog topics use <id> [articleId]
  withJson(
    command
      .command('use <id> [articleId]')
      .description(
        'mark a topic idea as used, optionally linking to a published article',
      ),
  ).action(async (id, articleId, options) => {
    try {
      await ensureAuth()
      const body = { status: 'used' }
      if (articleId) {
        body.usedForArticleId = articleId
      }
      const { topicIdea } = await updateTopicIdea(id, body)
      if (options.json) {
        printJson({ ok: true, id, status: 'used', title: topicIdea.title })
      } else {
        console.log(`Marked as used: ${topicIdea.title}`)
      }
    } catch (error) {
      fail(error, { json: options.json })
    }
  })

  return command
}

export default topicsCommand
