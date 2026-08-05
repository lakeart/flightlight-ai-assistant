const test = require('node:test')
const assert = require('node:assert/strict')

const arNavigation = require('../src/helper/arNavigation')

const route = [
  { name: 'turn', x: 30, y: 0 },
  { name: 'gate', x: 30, y: 50 }
]

test('right-side target rotates and shifts the AR guide to the right', () => {
  const state = arNavigation.calculateRouteState({
    current: { x: 0, y: 0 },
    heading: 0,
    route: route,
    activeIndex: 0,
    destinationName: 'G18'
  })

  assert.equal(state.turnInstruction, 'right')
  assert.equal(state.guideShapeClass, 'guide-turn-right')
  assert.ok(state.guideRotation > 0)
  assert.ok(state.pathOffset > 0)
})

test('small heading jitter keeps AR guide nearly straight and centered', () => {
  const state = arNavigation.calculateRouteState({
    current: { x: 0, y: 0 },
    heading: 5,
    route: [{ name: 'straight', x: 0, y: 80 }],
    activeIndex: 0,
    destinationName: 'G18'
  })

  assert.equal(state.turnInstruction, 'straight')
  assert.equal(state.guideShapeClass, 'guide-straight')
  assert.equal(state.guideRotation, 0)
  assert.ok(Math.abs(state.pathOffset) <= 2)
})

test('large heading error remains visible but constrained', () => {
  const state = arNavigation.calculateRouteState({
    current: { x: 0, y: 0 },
    heading: 0,
    route: [{ name: 'right', x: 80, y: 0 }],
    activeIndex: 0,
    destinationName: 'G18'
  })

  assert.equal(state.turnInstruction, 'right')
  assert.ok(state.guideRotation > 0)
  assert.ok(state.guideRotation <= 34)
  assert.ok(state.pathOffset <= 30)
})

test('boarding route follows check-in, security, then gate waypoints', () => {
  const route = arNavigation.buildAirportRoute('gate')

  assert.deepEqual(route.map(function (point) { return point.key }), [
    'checkin',
    'security',
    'gate'
  ])
})

test('security route stops at security without adding gate waypoint', () => {
  const route = arNavigation.buildAirportRoute('security')

  assert.deepEqual(route.map(function (point) { return point.key }), [
    'checkin',
    'security'
  ])
})

test('matching phone heading returns the guide to straight state', () => {
  const state = arNavigation.calculateRouteState({
    current: { x: 0, y: 0 },
    heading: 90,
    route: route,
    activeIndex: 0,
    destinationName: 'G18'
  })

  assert.equal(state.turnInstruction, 'straight')
  assert.equal(state.guideShapeClass, 'guide-straight')
  assert.ok(Math.abs(state.headingDelta) <= 14)
  assert.equal(state.guideRotation, 0)
})

test('arriving at a waypoint advances to the next segment and produces a turn cue', () => {
  const state = arNavigation.calculateRouteState({
    current: { x: 28, y: 0 },
    heading: 90,
    route: route,
    activeIndex: 0,
    destinationName: 'G18'
  })

  assert.equal(state.activeIndex, 1)
  assert.equal(state.justAdvanced, true)
  assert.equal(state.segmentTurnDirection, 'left')
  assert.match(state.immediateInstruction, /现在左转/)
})

test('arrival speech is emitted once for a final destination', () => {
  const state = arNavigation.calculateRouteState({
    current: { x: 29, y: 48 },
    heading: 0,
    route: route,
    activeIndex: 1,
    destinationName: 'G18'
  })

  assert.equal(state.arrived, true)

  const first = arNavigation.selectSpeechCue(state, {}, 1000)
  assert.match(first.text, /已接近G18/)

  const second = arNavigation.selectSpeechCue(state, first.nextSpeechState, 2000)
  assert.equal(second, null)
})

test('step dead reckoning advances position and reduces remaining distance', () => {
  const before = arNavigation.calculateRouteState({
    current: { x: 0, y: 0 },
    heading: 0,
    route: [{ name: 'straight', x: 0, y: 50 }],
    activeIndex: 0,
    destinationName: 'gate'
  })
  const nextPoint = arNavigation.moveBySteps({ x: 0, y: 0 }, 0, 10)
  const after = arNavigation.calculateRouteState({
    current: nextPoint,
    heading: 0,
    route: [{ name: 'straight', x: 0, y: 50 }],
    activeIndex: 0,
    destinationName: 'gate'
  })

  assert.ok(nextPoint.y > 0)
  assert.ok(after.totalRemainingMeters < before.totalRemainingMeters)
})
