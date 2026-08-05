const test = require('node:test')
const assert = require('node:assert/strict')

const airportIntent = require('../src/helper/airportIntent')

test('fallback intent detects airport help phone request', () => {
  const intent = airportIntent.detectFallbackIntent('我需要帮助，请联系机场客服')

  assert.equal(intent.type, 'help_phone')
  assert.equal(intent.phone, '02224906363')
})

test('fallback intent detects navigation to security checkpoint', () => {
  const intent = airportIntent.detectFallbackIntent('我要去安检口')

  assert.equal(intent.type, 'navigate_security')
})

test('fallback intent detects selecting the first flight', () => {
  const intent = airportIntent.detectFallbackIntent('选择第一趟航班')

  assert.equal(intent.type, 'select_flight')
  assert.equal(intent.ordinal, 1)
})

test('fallback intent detects selected-flight countdown question', () => {
  const intent = airportIntent.detectFallbackIntent('我的航班还有多久起飞')

  assert.equal(intent.type, 'flight_countdown')
})

test('fallback intent detects asking about the second flight without selecting it', () => {
  const intent = airportIntent.detectFallbackIntent('第二趟航班多少钱')

  assert.equal(intent.type, 'flight_detail')
  assert.equal(intent.ordinal, 2)
  assert.equal(intent.field, 'price')
})

test('fallback intent detects selecting the second flight for booking context', () => {
  const intent = airportIntent.detectFallbackIntent('预定第二趟航班')

  assert.equal(intent.type, 'select_flight')
  assert.equal(intent.ordinal, 2)
})

test('parses strict AI intent JSON from assistant response', () => {
  const intent = airportIntent.parseAiIntent('{"type":"navigate_gate","target":"gate"}')

  assert.equal(intent.type, 'navigate_gate')
  assert.equal(intent.target, 'gate')
})

test('AI classifier failure falls back to keyword intent', async () => {
  const intent = await airportIntent.classify('我要去值机柜台', function () {
    return Promise.reject(new Error('network down'))
  })

  assert.equal(intent.type, 'navigate_checkin')
})
test('intent prompt documents flight detail and airport navigation JSON contract', () => {
  const prompt = airportIntent.buildPrompt('第二趟航班多少钱')

  assert.match(prompt, /flight_detail/)
  assert.match(prompt, /navigate_checkin/)
  assert.match(prompt, /navigate_security/)
  assert.match(prompt, /navigate_gate/)
})
