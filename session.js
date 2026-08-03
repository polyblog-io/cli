/* Copyright 2013 - 2024 Waiterio LLC */
const createSessionStore = require('@monorepool/agentfirst/sessionStore.js')

// One store for both auth modes (browser session tokens + API key secret),
// backed by node-localstorage in ~/.polyblog/ — the same directory and the
// same key names the CLI has always written, so existing sessions keep
// working unchanged.
module.exports = createSessionStore({ productDirName: 'polyblog' })
