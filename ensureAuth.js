/* Copyright 2013 - 2024 Waiterio LLC */
const createEnsureAuth = require('@monorepool/agentfirst/ensureAuth.js')
const loginWithBrowser = require('@monorepool/agentfirst/loginWithBrowser.js')
const resolveCredential = require('@monorepool/agentfirst/resolveCredential.js')
const {
  setAccessTokenForPolyblogClient,
  setAccessTokenCallbackForPolyblogClient,
} = require('@polyblog/client/accessToken.js')
const { setApiKeyForPolyblogClient } = require('@polyblog/client/apiKey.js')
const {
  isRefreshTokenExpired,
  setRefreshTokenForPolyblogClient,
} = require('@polyblog/client/refreshToken.js')
const getAppUrl = require('./getAppUrl.js')
const session = require('./session.js')

// Resolves how this invocation authenticates and feeds the credential to the
// bundled @polyblog/client. Precedence — stored browser session > stored API
// key > POLYBLOG_API_KEY — comes from agentfirst's resolveCredential
// (wapiworld's rule: a globally-exported key must not silently hijack an
// interactive session).
//
// In @polyblog/client/http.js the API key OUTRANKS the token, the opposite
// order — so the key is only ever set on the client when no session claimed
// the invocation, and the client's token slots are cleared whenever the key
// wins.
//
// Headless (no TTY) with no credential: fails in milliseconds with
// instructions on stderr instead of opening a browser. On a terminal the
// pre-agentfirst behavior is kept: the browser login starts by itself.

const BINARY_NAME = 'polyblog'
const ENV_KEY_NAME = 'POLYBLOG_API_KEY'

const failFastHeadless = createEnsureAuth({
  session,
  envKeyName: ENV_KEY_NAME,
  binaryName: BINARY_NAME,
  appUrl: getAppUrl(),
})

function isInteractive() {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY)
}

function hydrateClientSession() {
  setApiKeyForPolyblogClient(null)
  setAccessTokenForPolyblogClient(session.getAccessToken())
  setRefreshTokenForPolyblogClient(session.getRefreshToken())
  // Persist refreshed access tokens, exactly like the old
  // session/rehydrateSession.js did.
  setAccessTokenCallbackForPolyblogClient(accessToken =>
    session.setAccessToken(accessToken),
  )
}

function dropExpiredSession() {
  // Unregister the persist callback BEFORE clearing the client's token, so
  // the null is not written back into the store as a real value.
  setAccessTokenCallbackForPolyblogClient(null)
  setAccessTokenForPolyblogClient(null)
  setRefreshTokenForPolyblogClient(null)
  // Drop only the token keys: a stored API key secret stays usable, so an
  // expired browser session degrades to key mode instead of logging out.
  session.remove('accessToken')
  session.remove('refreshToken')
}

function resolveLiveCredential() {
  let resolved = resolveCredential({ session, envKeyName: ENV_KEY_NAME })

  if (resolved.mode === 'token') {
    hydrateClientSession()

    if (isRefreshTokenExpired()) {
      dropExpiredSession()
      resolved = resolveCredential({ session, envKeyName: ENV_KEY_NAME })
    }
  }

  return resolved
}

module.exports = async function ensureAuth() {
  let resolved = resolveLiveCredential()

  if (!resolved.mode) {
    if (isInteractive()) {
      console.log('Please login first')
      await loginWithBrowser({ appUrl: getAppUrl(), session })
      resolved = resolveLiveCredential()
    } else {
      // Throws with instructions naming `polyblog login` and
      // POLYBLOG_API_KEY — never auto-opens a browser without a terminal.
      await failFastHeadless()
    }
  }

  if (resolved.mode === 'key') {
    setApiKeyForPolyblogClient(resolved.credential)
  }

  return resolved
}
