/* Copyright 2013 - 2024 Waiterio LLC */

import path from 'node:path'

import fs from 'fs-extra'

import getConfigPath from './getConfigPath.js'

export default function getTopicSources() {
  const configPath = getConfigPath()
  if (!configPath) return undefined

  const candidate = path.resolve(path.dirname(configPath), 'topicSources.json')

  if (!fs.existsSync(candidate)) return undefined

  const raw = fs.readFileSync(candidate, 'utf8')
  return JSON.parse(raw)
}
