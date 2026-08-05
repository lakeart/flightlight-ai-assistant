const test = require('node:test')
const assert = require('node:assert/strict')

const {
  validateSearchRequest,
  mergeProviderResults,
  buildProviderLinks
} = require('../server/lib/flight-core')

test('validates and normalizes a domestic one-way search request', () => {
  const query = validateSearchRequest({
    origin: ' 北京 ',
    destination: '上海',
    departure_date: '2026-06-21',
    departure_time_start: '06:00',
    departure_time_end: '12:00'
  }, new Date('2026-06-20T04:00:00.000Z'))
  assert.equal(query.origin, '北京')
  assert.equal(query.originCode, 'BJS')
  assert.equal(query.destinationCode, 'SHA')
  assert.equal(query.adults, 1)
  assert.equal(query.cabin, 'economy')
})

test('rejects unsupported cities and invalid time ranges', () => {
  assert.throws(
    () => validateSearchRequest({ origin: '火星', destination: '上海', departure_date: '2026-06-21' }),
    /Unsupported origin/
  )
  assert.throws(
    () => validateSearchRequest(
      { origin: '北京', destination: '上海', departure_date: '2026-06-21', departure_time_start: '12:00', departure_time_end: '06:00' },
      new Date('2026-06-20T04:00:00.000Z')
    ),
    /time range/
  )
})

test('merges provider offers, deduplicates flights, and sorts by lowest price', () => {
  const merged = mergeProviderResults([
    { provider: 'ctrip', flights: [
      { flightNumber: 'MU5102', airline: '东方航空', departureTime: '08:00', arrivalTime: '10:10', departureAirport: '首都机场', arrivalAirport: '虹桥机场', price: 680, bookingUrl: 'https://ctrip.test/a' }
    ] },
    { provider: 'qunar', flights: [
      { flightNumber: 'MU5102', airline: '东方航空', departureTime: '08:00', arrivalTime: '10:10', departureAirport: '首都机场', arrivalAirport: '虹桥机场', price: 620, bookingUrl: 'https://qunar.test/a' },
      { flightNumber: 'CA1501', airline: '中国国航', departureTime: '07:30', arrivalTime: '09:45', departureAirport: '首都机场', arrivalAirport: '虹桥机场', price: 560, bookingUrl: 'https://qunar.test/b' }
    ] }
  ])
  assert.equal(merged.length, 2)
  assert.equal(merged[0].flightNumber, 'CA1501')
  assert.equal(merged[0].lowestPrice, 560)
  assert.equal(merged[1].offers.length, 2)
  assert.equal(merged[1].lowestPrice, 620)
})

test('builds fixed provider URLs without accepting arbitrary target URLs', () => {
  const links = buildProviderLinks({
    origin: '北京', destination: '上海', originCode: 'BJS', destinationCode: 'SHA',
    departure_date: '2026-06-21', adults: 1
  })
  assert.match(links.ctrip, /^https:\/\/flights\.ctrip\.com\//)
  assert.match(links.qunar, /^https:\/\/flight\.qunar\.com\//)
})
