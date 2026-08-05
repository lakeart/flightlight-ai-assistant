const test = require('node:test')
const assert = require('node:assert/strict')

const flightStore = require('../src/helper/flightStore')

function createStorageEngine() {
  const values = {}
  return {
    values,
    set(options) {
      values[options.key] = options.value
      if (options.success) options.success()
    },
    get(options) {
      if (Object.prototype.hasOwnProperty.call(values, options.key)) {
        if (options.success) options.success(values[options.key])
      } else if (options.success) {
        options.success(options.default || '')
      }
    }
  }
}

test('builds local detail answer for the second flight without selecting it', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  await flightStore.save({
    query: { departure_date: '2026-06-28' },
    flights: [
      { flightNumber: 'GS1001', airline: 'Tianjin Air', departureTime: '09:30', arrivalTime: '11:40', lowestPrice: 520 },
      { flightNumber: 'CA1802', airline: 'Air China', departureTime: '11:10', arrivalTime: '13:20', lowestPrice: 680 }
    ]
  })

  const answer = flightStore.buildFlightDetailAnswer({ ordinal: 2, field: 'price' })

  assert.match(answer, /CA1802/)
  assert.match(answer, /680/)
  assert.equal(flightStore.getSelectedFlight(), null)
})

test('saves flight result with resultId and reads it after memory is cleared', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  const result = {
    query: {
      origin: '上海',
      destination: '北京',
      departure_date: '2026-06-28',
      departure_time_start: '06:00',
      departure_time_end: '12:00',
      adults: 1
    },
    flights: [
      {
        flightNumber: 'CA1501',
        airline: '中国国航',
        departureTime: '07:30',
        arrivalTime: '09:45',
        lowestPrice: 560,
        offers: []
      }
    ],
    warnings: []
  }

  const resultId = await flightStore.save(result)
  assert.match(resultId, /^flight_result_/)
  assert.equal(result.resultId, resultId)

  flightStore.clearMemory()
  const restored = await flightStore.getById(resultId)
  assert.equal(restored.resultId, resultId)
  assert.equal(restored.flights.length, 1)
  assert.equal(restored.flights[0].lowestPrice, 560)
})

test('builds route params from saved flight result', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()
  const result = {
    resultId: 'flight_result_fixed',
    query: {
      origin: '北京',
      destination: '上海',
      departure_date: '2026-06-28',
      departure_time_start: '12:00',
      departure_time_end: '18:00',
      adults: 2
    }
  }

  const params = flightStore.buildRouteParams('flight_result_fixed', result)
  assert.deepEqual(params, {
    resultId: 'flight_result_fixed',
    origin: '北京',
    destination: '上海',
    departure_date: '2026-06-28',
    departure_time_start: '12:00',
    departure_time_end: '18:00',
    adults: '2'
  })
})

test('selects a flight from the latest saved result by ordinal', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  await flightStore.save({
    query: { departure_date: '2026-06-28' },
    flights: [
      { flightNumber: 'GS1001', airline: '天津航空', departureTime: '09:30' },
      { flightNumber: 'CA1802', airline: '中国国航', departureTime: '11:10' }
    ]
  })

  const selected = flightStore.selectFlight({ ordinal: 2 })

  assert.equal(selected.flightNumber, 'CA1802')
  assert.equal(flightStore.getSelectedFlight().flight.flightNumber, 'CA1802')
})

test('selects a flight from the latest saved result by departure time', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  await flightStore.save({
    query: { departure_date: '2026-06-28' },
    flights: [
      { flightNumber: 'GS1001', airline: '天津航空', departureTime: '09:30' },
      { flightNumber: 'CA1802', airline: '中国国航', departureTime: '11:10' }
    ]
  })

  const selected = flightStore.selectFlight({ departureTime: '11:10' })

  assert.equal(selected.flightNumber, 'CA1802')
})

test('restores latest saved result before selecting a flight asynchronously', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  await flightStore.save({
    query: { departure_date: '2026-06-28' },
    flights: [
      { flightNumber: 'GS1001', airline: '澶╂触鑸┖', departureTime: '09:30' },
      { flightNumber: 'CA1802', airline: '涓浗鍥借埅', departureTime: '11:10' }
    ]
  })
  flightStore.clearMemory()

  const selected = await flightStore.selectFlightAsync({ ordinal: 2 })

  assert.equal(selected.flightNumber, 'CA1802')
  assert.equal(flightStore.getSelectedFlight().flight.flightNumber, 'CA1802')
})

test('restores latest saved result before answering a flight detail asynchronously', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  await flightStore.save({
    query: { departure_date: '2026-06-28' },
    flights: [
      { flightNumber: 'GS1001', airline: 'Tianjin Air', departureTime: '09:30', arrivalTime: '11:40', lowestPrice: 520 },
      { flightNumber: 'CA1802', airline: 'Air China', departureTime: '11:10', arrivalTime: '13:20', lowestPrice: 680 }
    ]
  })
  flightStore.clearMemory()

  const answer = await flightStore.buildFlightDetailAnswerAsync({ ordinal: 2, field: 'price' })

  assert.match(answer, /CA1802/)
  assert.match(answer, /680/)
})

test('builds countdown text from selected flight departure time in Beijing time', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  await flightStore.save({
    query: { departure_date: '2026-06-28' },
    flights: [
      { flightNumber: 'GS1001', airline: '天津航空', departureTime: '09:30' }
    ]
  })
  flightStore.selectFlight({ ordinal: 1 })

  const countdown = flightStore.buildSelectedFlightCountdown(new Date('2026-06-28T00:10:00Z'))

  assert.match(countdown, /GS1001/)
  assert.match(countdown, /约1小时20分钟/)
})
test('restores selected flight countdown from storage after page memory is cleared', async () => {
  const storage = createStorageEngine()
  flightStore.__setStorageEngine(storage)
  flightStore.clear()

  await flightStore.save({
    query: { departure_date: '2026-06-28' },
    flights: [
      { flightNumber: 'GS1001', airline: '澶╂触鑸┖', departureTime: '09:30' },
      { flightNumber: 'CA1802', airline: '涓浗鍥借埅', departureTime: '11:10' }
    ]
  })
  flightStore.selectFlight({ ordinal: 2 })
  flightStore.clearMemory()

  const countdown = await flightStore.buildSelectedFlightCountdownAsync(new Date('2026-06-28T01:10:00Z'))

  assert.match(countdown, /CA1802/)
  assert.match(countdown, /2/)
})
