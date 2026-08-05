const test = require('node:test')
const assert = require('node:assert/strict')

const resolver = require('../src/helper/flightResultResolver')

test('rebuilds fallback flight result from route params when stored result is unavailable', () => {
  const result = resolver.buildFallbackFromRouteParams({
    origin: '上海',
    destination: '北京',
    departure_date: '2026-06-28',
    departure_time_start: '06:00',
    departure_time_end: '12:00',
    adults: '1'
  })

  assert.equal(result.query.origin, '上海')
  assert.equal(result.query.destination, '北京')
  assert.equal(result.query.departure_date, '2026-06-28')
  assert.ok(result.flights.length > 0)
})

test('does not rebuild result when required route params are missing', () => {
  assert.equal(resolver.buildFallbackFromRouteParams({ origin: '上海' }), null)
})
