/* Copyright 2013 - 2024 Waiterio LLC */
const {
  setAccessTokenForPolyblogClient,
  setAccessTokenCallbackForPolyblogClient,
} = require('@polyblog/client/accessToken.js')
const {
  setRefreshTokenForPolyblogClient,
} = require('@polyblog/client/refreshToken.js')
const getAccessToken = require('./getAccessToken.js')
const getRefreshToken = require('./getRefreshToken.js')
const setAccessToken = require('./setAccessToken.js')

module.exports = async function rehydrateSession() {
  const accessToken = getAccessToken()
  const refreshToken = getRefreshToken()

  setAccessTokenForPolyblogClient(accessToken)
  setRefreshTokenForPolyblogClient(refreshToken)
  setAccessTokenCallbackForPolyblogClient(setAccessToken)
}
