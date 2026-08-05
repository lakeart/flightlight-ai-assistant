const { getBrowser } = require('../browser')
const {
  extractFlightsFromPayload,
  extractFlightsFromText,
  filterFlightsByTime
} = require('../lib/provider-parser')

const BLOCK_PATTERNS = /验证码|安全验证|访问过于频繁|异常请求|Access Denied|verify you are human|whaleguard block/i

function providerName(provider) {
  return provider === 'ctrip' ? '携程' : '去哪儿'
}

function dedupe(flights) {
  const map = new Map()
  for (const flight of flights) {
    const key = flight.flightNumber + '|' + flight.departureTime + '|' + flight.arrivalTime
    const previous = map.get(key)
    if (!previous || (previous.price === null && flight.price !== null)) map.set(key, flight)
  }
  return Array.from(map.values())
}

async function searchWithBrowser(provider, query, bookingUrl) {
  const browser = await getBrowser()
  const context = await browser.newContext({
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    viewport: { width: 1365, height: 900 }
  })
  const page = await context.newPage()
  const networkFlights = []
  let blocked = false

  page.on('response', async response => {
    try {
      const contentType = response.headers()['content-type'] || ''
      if (!/json/i.test(contentType)) return
      const payload = await response.json()
      networkFlights.push(...extractFlightsFromPayload(payload, provider, bookingUrl))
    } catch (_) {}
  })

  try {
    await page.goto(bookingUrl, { waitUntil: 'commit', timeout: 20000 })
    await page.waitForTimeout(10000)
    const bodyText = await page.locator('body').innerText({ timeout: 3000 }).catch(() => '')
    blocked = BLOCK_PATTERNS.test(bodyText)
    if (blocked) {
      return { provider, status: 'blocked', flights: [], message: providerName(provider) + '触发访问验证' }
    }

    const cardTexts = await page.locator('[class*="flight"], [class*="route"], [class*="item"]')
      .allTextContents()
      .catch(() => [])
    const domFlights = []
    for (const text of cardTexts.slice(0, 400)) {
      domFlights.push(...extractFlightsFromText(text, provider, bookingUrl))
    }

    const flights = filterFlightsByTime(
      dedupe(networkFlights.concat(domFlights)),
      query.departure_time_start,
      query.departure_time_end
    ).slice(0, 60)
    return {
      provider,
      status: flights.length ? 'ok' : 'empty',
      flights,
      message: flights.length ? '' : providerName(provider) + '未返回可用航班，已保留查询链接'
    }
  } catch (error) {
    console.log('[FLIGHT-PROXY] ' + provider + ' error: ' + error.message)
    return { provider, status: 'error', flights: [], message: providerName(provider) + '暂时不可用，已保留查询链接' }
  } finally {
    await context.close().catch(() => {})
  }
}

module.exports = { searchWithBrowser }
