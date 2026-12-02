/* Copyright 2013 - 2024 Waiterio LLC */
import createEnsureAuth from '@monorepool/agentfirst/ensureAuth.js'
import loginWithBrowser from '@monorepool/agentfirst/loginWithBrowser.js'
import resolveCredential from '@monorepool/agentfirst/resolveCredential.js'
import {
  setAccessTokenCallbackForPolyblogClient,
  setAccessTokenForPolyblogClient,
} from '@polyblog/client/accessToken.js'
import { setApiKeyForPolyblogClient } from '@polyblog/client/apiKey.js'
import {
  isRefreshTokenExpired,
  setRefreshTokenForPolyblogClient,
} from '@polyblog/client/refreshToken.js'

import brand from './brand.js'
import getApiUrl from './getApiUrl.js'
import getAppUrl from './getAppUrl.js'
import packageJson from './package.json' with { type: 'json' }
import session from './session.js'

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
// pre-agentfirst behavior is kept: the browser login starts by itself, and it
// also offers a one-time code, so a terminal on a remote desktop can be logged
// in from a phone.

const BINARY_NAME = 'polyblog'
const ENV_KEY_NAME = 'POLYBLOG_API_KEY'

const failFastHeadless = createEnsureAuth({
  session,
  envKeyName: ENV_KEY_NAME,
  binaryName: BINARY_NAME,
  appUrl: getAppUrl(),
  getApiUrl,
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

export default async function ensureAuth() {
  let resolved = resolveLiveCredential()

  if (!resolved.mode) {
    if (isInteractive()) {
      console.log('Please login first')
      await loginWithBrowser({
        ...brand,
        appUrl: getAppUrl(),
        getApiUrl,
        binaryName: BINARY_NAME,
        version: packageJson.version,
        session,
      })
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
