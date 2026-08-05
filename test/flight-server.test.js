const test = require('node:test')
const assert = require('node:assert/strict')

const { createApp } = require('../server')

function startTestServer(providers) {
  return new Promise(resolve => {
    const server = createApp({ providers }).listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: 'http://127.0.0.1:' + server.address().port })
    })
  })
}

test('flight search endpoint returns normalized provider data', async t => {
  const providers = [{
    name: 'qunar',
    search: async (query, links) => ({
      provider: 'qunar',
      status: 'ok',
      message: '',
      flights: [{
        flightNumber: 'CA1501', airline: '中国国航', departureTime: '07:30', arrivalTime: '09:45',
        departureAirport: '首都机场', arrivalAirport: '虹桥机场', price: 560, bookingUrl: links.qunar
      }]
    })
  }]
  const { server, baseUrl } = await startTestServer(providers)
  t.after(() => server.close())
  const response = await fetch(baseUrl + '/api/flights/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      origin: '北京', destination: '上海', departure_date: '2099-06-21',
      departure_time_start: '06:00', departure_time_end: '12:00'
    })
  })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.code, 0)
  assert.equal(body.flights.length, 1)
  assert.equal(body.flights[0].lowestPrice, 560)
  assert.match(body.fallbackLinks.qunar, /^https:\/\/flight\.qunar\.com/)
})

test('flight search endpoint rejects invalid input', async t => {
  const { server, baseUrl } = await startTestServer([])
  t.after(() => server.close())
  const response = await fetch(baseUrl + '/api/flights/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ origin: '火星', destination: '上海', departure_date: '2099-06-21' })
  })
  assert.equal(response.status, 400)
})
