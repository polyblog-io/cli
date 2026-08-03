/* Copyright 2013 - 2024 Waiterio LLC */

const {
  setAccessTokenForPolyblogClient,
  setAccessTokenCallbackForPolyblogClient,
} = require('@polyblog/client/accessToken.js')
const {
  setRefreshTokenForPolyblogClient,
} = require('@polyblog/client/refreshToken.js')
const localStorage = require('./localStorage.js')

module.exports = function clearSession() {
  localStorage.clear()

  setAccessTokenCallbackForPolyblogClient(null)

  setAccessTokenForPolyblogClient(null)
  setRefreshTokenForPolyblogClient(null)
}
