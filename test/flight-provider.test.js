const test = require('node:test')
const assert = require('node:assert/strict')

const {
  extractFlightsFromPayload,
  extractFlightsFromText,
  filterFlightsByTime
} = require('../server/lib/provider-parser')
const { TtlCache } = require('../server/lib/ttl-cache')

test('extracts ctrip-like nested JSON flight data', () => {
  const payload = {
    data: {
      routeList: [{
        legs: [{
          flight: {
            flightNo: 'MU5102',
            airlineName: '东方航空',
            departureDateTime: '2026-06-21 08:00:00',
            arrivalDateTime: '2026-06-21 10:10:00',
            departureAirportName: '首都国际机场',
            arrivalAirportName: '虹桥国际机场'
          },
          price: { adultPrice: 680 }
        }]
      }]
    }
  }
  const flights = extractFlightsFromPayload(payload, 'ctrip', 'https://ctrip.test/search')
  assert.equal(flights.length, 1)
  assert.equal(flights[0].flightNumber, 'MU5102')
  assert.equal(flights[0].price, 680)
})

test('extracts qunar-like JSON flight data', () => {
  const payload = {
    result: [{
      flightCode: 'CA1501',
      airlineShortName: '中国国航',
      depTime: '07:30',
      arrTime: '09:45',
      depAirport: '首都机场',
      arrAirport: '虹桥机场',
      minPrice: 560
    }]
  }
  const flights = extractFlightsFromPayload(payload, 'qunar', 'https://qunar.test/search')
  assert.equal(flights.length, 1)
  assert.equal(flights[0].flightNumber, 'CA1501')
  assert.equal(flights[0].price, 560)
})

test('extracts a rendered flight card from visible text', () => {
  const text = '东方航空 MU5102\n08:00 首都国际机场 T2\n10:10 虹桥国际机场 T2\n¥680起'
  const flights = extractFlightsFromText(text, 'ctrip', 'https://ctrip.test/search')
  assert.equal(flights[0].flightNumber, 'MU5102')
  assert.equal(flights[0].departureTime, '08:00')
  assert.equal(flights[0].price, 680)
})

test('filters flights by requested departure time', () => {
  const flights = [
    { flightNumber: 'CA1001', departureTime: '05:30' },
    { flightNumber: 'CA1002', departureTime: '08:30' },
    { flightNumber: 'CA1003', departureTime: '13:30' }
  ]
  const filtered = filterFlightsByTime(flights, '06:00', '12:00')
  assert.deepEqual(filtered.map(item => item.flightNumber), ['CA1002'])
})

test('ttl cache expires entries', async () => {
  let now = 1000
  const cache = new TtlCache(500, () => now)
  cache.set('key', { value: 1 })
  assert.deepEqual(cache.get('key'), { value: 1 })
  now = 1600
  assert.equal(cache.get('key'), undefined)
})
