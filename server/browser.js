const fs = require('node:fs')
const { chromium } = require('playwright-core')

let browserPromise

function resolveExecutable() {
  const configured = process.env.BROWSER_EXECUTABLE
  const candidates = [
    configured,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/microsoft-edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  ].filter(Boolean)
  const executable = candidates.find(candidate => fs.existsSync(candidate))
  if (!executable) throw new Error('No supported browser found; set BROWSER_EXECUTABLE')
  return executable
}

function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      executablePath: resolveExecutable(),
      headless: process.env.HEADLESS !== 'false',
      args: ['--disable-dev-shm-usage']
    }).catch(error => {
      browserPromise = undefined
      throw error
    })
  }
  return browserPromise
}

async function closeBrowser() {
  if (!browserPromise) return
  try {
    const browser = await browserPromise
    await browser.close()
  } finally {
    browserPromise = undefined
  }
}

module.exports = { getBrowser, closeBrowser, resolveExecutable }
