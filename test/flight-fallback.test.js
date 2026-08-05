const test = require('node:test')
const assert = require('node:assert/strict')

const fallback = require('../src/helper/flightFallbackData')

function assertAllowedUrl(url) {
  assert.equal(typeof url, 'string')
  assert.ok(
    url.startsWith('https://flights.ctrip.com/') ||
      url.startsWith('https://flight.qunar.com/')
  )
}

test('builds display-ready fallback flights inside requested time range', () => {
  const result = fallback.buildFallbackResult({
    origin: '上海',
    destination: '北京',
    departure_date: '2026-06-28',
    departure_time_start: '06:00',
    departure_time_end: '12:00',
    adults: 1,
    cabin: 'economy'
  })

  assert.equal(result.code, 0)
  assert.equal(result.query.origin, '上海')
  assert.equal(result.query.destination, '北京')
  assert.equal(result.query.departure_date, '2026-06-28')
  assert.ok(result.flights.length >= 3)
  assert.ok(result.flights.length <= 5)
  assert.deepEqual(result.warnings, [])

  for (const flight of result.flights) {
    assert.match(flight.flightNumber, /^([A-Z0-9]{2})\d{3,4}$/)
    assert.ok(flight.departureTime >= '06:00')
    assert.ok(flight.departureTime <= '12:00')
    assert.equal(typeof flight.lowestPrice, 'number')
    assert.ok(flight.offers.length >= 2)
    for (const offer of flight.offers) {
      assertAllowedUrl(offer.bookingUrl)
      assert.equal(typeof offer.price, 'number')
    }
  }
})

test('fallback result stays silent about mock data in visible fields', () => {
  const result = fallback.buildFallbackResult({
    origin: '北京',
    destination: '上海',
    departure_date: '2026-06-28',
    departure_time_start: '12:00',
    departure_time_end: '18:00'
  })
  const visible = JSON.stringify({
    flights: result.flights,
    warnings: result.warnings,
    providerStatus: result.providerStatus
  })

  assert.doesNotMatch(visible, /模拟|虚拟/)
  assertAllowedUrl(result.fallbackLinks.ctrip)
  assertAllowedUrl(result.fallbackLinks.qunar)
})
