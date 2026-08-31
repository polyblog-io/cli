/* Copyright 2013 - 2024 Waiterio LLC */
import agentfirstSignupCommand from '@monorepool/agentfirst/signupCommand.js'

import getApiUrl from './getApiUrl.js'
import getAppUrl from './getAppUrl.js'
import session from './session.js'

const BINARY_NAME = 'polyblog'

// The step that used to need a person. `login` assumes the account exists;
// an agent pointed at polyblog.io for the first time has no account to log
// into, and the browser flow it fell into blocked with nobody there to
// complete it.
//
//   polyblog signup --email editor@example.com --json
//
// stores the session in the same ~/.polyblog the browser flow writes, so
// every other command works immediately afterwards.
function signupCommand() {
  return agentfirstSignupCommand({
    binaryName: BINARY_NAME,
    getApiUrl,
    appUrl: getAppUrl(),
    session,
  })
}

export default signupCommand
