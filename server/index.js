const express = require('express')
const { validateSearchRequest, buildProviderLinks, mergeProviderResults } = require('./lib/flight-core')
const { TtlCache } = require('./lib/ttl-cache')
const { searchCtrip } = require('./providers/ctrip')
const { searchQunar } = require('./providers/qunar')
const { closeBrowser, resolveExecutable } = require('./browser')

const PORT = Number(process.env.FLIGHT_PROXY_PORT || 8787)
const CACHE_MS = 5 * 60 * 1000
const PROVIDER_TIMEOUT_MS = 25000
const cache = new TtlCache(CACHE_MS)
const rateBuckets = new Map()

function withTimeout(promise, timeoutMs, provider) {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve({
      provider,
      status: 'timeout',
      flights: [],
      message: provider + '查询超时'
    }), timeoutMs)
    Promise.resolve(promise).then(result => {
      clearTimeout(timer)
      resolve(result)
    }).catch(error => {
      clearTimeout(timer)
      resolve({
        provider,
        status: 'error',
        flights: [],
        message: provider + '查询失败：' + error.message
      })
    })
  })
}

function rateLimit(req, res, next) {
  const key = req.ip || req.socket.remoteAddress || 'unknown'
  const now = Date.now()
  const bucket = rateBuckets.get(key) || { start: now, count: 0 }
  if (now - bucket.start >= 60000) {
    bucket.start = now
    bucket.count = 0
  }
  bucket.count += 1
  rateBuckets.set(key, bucket)
  if (bucket.count > 30) {
    res.status(429).json({ code: 429, message: '请求过于频繁，请稍后再试' })
    return
  }
  next()
}

function createApp(options = {}) {
  const app = express()
  const providers = options.providers || [
    { name: 'ctrip', search: searchCtrip },
    { name: 'qunar', search: searchQunar }
  ]
  app.disable('x-powered-by')
  app.use(express.json({ limit: '32kb' }))
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })
  app.use(rateLimit)

  app.get('/health', (req, res) => {
    let browserExecutable = ''
    try { browserExecutable = resolveExecutable() } catch (_) {}
    res.json({ status: 'ok', browserReady: Boolean(browserExecutable), browserExecutable })
  })

  app.post('/api/flights/search', async (req, res) => {
    let query
    try {
      query = validateSearchRequest(req.body || {})
    } catch (error) {
      res.status(400).json({ code: 400, message: error.message })
      return
    }
    const links = buildProviderLinks(query)
    const cacheKey = JSON.stringify(query)
    const cached = cache.get(cacheKey)
    if (cached) {
      res.json({ ...cached, cached: true })
      return
    }

    const providerResults = await Promise.all(providers.map(provider =>
      withTimeout(provider.search(query, links), PROVIDER_TIMEOUT_MS, provider.name)
    ))
    const flights = mergeProviderResults(providerResults)
    const response = {
      code: 0,
      query,
      fetchedAt: new Date().toISOString(),
      cached: false,
      flights,
      providers: providerResults.map(result => ({
        provider: result.provider,
        status: result.status,
        count: (result.flights || []).length,
        message: result.message || ''
      })),
      warnings: providerResults.filter(result => result.status !== 'ok').map(result => result.message).filter(Boolean),
      fallbackLinks: links
    }
    cache.set(cacheKey, response)
    res.json(response)
  })

  app.use((error, req, res, next) => {
    console.error('[FLIGHT-PROXY]', error)
    res.status(500).json({ code: 500, message: '航班代理内部错误' })
  })
  return app
}

if (require.main === module) {
  const app = createApp()
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log('[FLIGHT-PROXY] listening on http://0.0.0.0:' + PORT)
  })
  async function shutdown() {
    server.close()
    await closeBrowser()
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

module.exports = { createApp }
