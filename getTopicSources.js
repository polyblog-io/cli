/* Copyright 2013 - 2024 Waiterio LLC */
const fs = require('fs-extra')
const path = require('node:path')
const getConfigPath = require('./getConfigPath.js')

module.exports = function getTopicSources() {
  const configPath = getConfigPath()
  if (!configPath) return undefined

  const candidate = path.resolve(path.dirname(configPath), 'topicSources.json')

  if (!fs.existsSync(candidate)) return undefined

  const raw = fs.readFileSync(candidate, 'utf8')
  return JSON.parse(raw)
}
