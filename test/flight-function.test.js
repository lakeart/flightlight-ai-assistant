const test = require('node:test')
const assert = require('node:assert/strict')

const flightTools = require('../src/helper/flightTools')

test('date context resolves tomorrow in Asia/Shanghai', () => {
  const context = flightTools.getDateContext(new Date('2026-06-20T04:00:00.000Z'))
  assert.equal(context.today, '2026-06-20')
  assert.equal(context.tomorrow, '2026-06-21')
})

test('parses a valid search_flights call and applies defaults', () => {
  const result = flightTools.parseAssistantFlightResponse(
    '<APIs>[{"name":"search_flights","parameters":{"origin":"北京","destination":"上海","departure_date":"2026-06-21","departure_time_start":"06:00","departure_time_end":"12:00"}}]</APIs>'
  )
  assert.equal(result.type, 'tool_call')
  assert.deepEqual(result.parameters, {
    origin: '北京',
    destination: '上海',
    departure_date: '2026-06-21',
    departure_time_start: '06:00',
    departure_time_end: '12:00',
    adults: 1,
    cabin: 'economy'
  })
})

test('keeps an ordinary assistant response as a message', () => {
  const result = flightTools.parseAssistantFlightResponse('你好，我可以帮助你查询航班。')
  assert.deepEqual(result, { type: 'message', content: '你好，我可以帮助你查询航班。' })
})

test('rejects unknown tools and invalid dates', () => {
  assert.throws(
    () => flightTools.parseAssistantFlightResponse('<APIs>[{"name":"delete_order","parameters":{}}]</APIs>'),
    /Unsupported tool/
  )
  assert.throws(
    () => flightTools.parseAssistantFlightResponse('<APIs>[{"name":"search_flights","parameters":{"origin":"北京","destination":"上海","departure_date":"2026-02-30"}}]</APIs>'),
    /departure_date/
  )
})

test('tool system prompt contains current date and strict tool contract', () => {
  const prompt = flightTools.buildFlightToolSystem(new Date('2026-06-20T04:00:00.000Z'))
  assert.match(prompt, /2026-06-20/)
  assert.match(prompt, /2026-06-21/)
  assert.match(prompt, /search_flights/)
  assert.match(prompt, /<APIs>/)
})
