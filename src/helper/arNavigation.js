var WAYPOINT_RADIUS_METERS = 8
var ARRIVAL_RADIUS_METERS = 8
var STEP_LENGTH_METERS = 0.72

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function normalizeHeading(value) {
  if (value === undefined || value === null || isNaN(value)) return 0
  var degree = Number(value)
  while (degree < 0) degree += 360
  while (degree >= 360) degree -= 360
  return degree
}

function angleDelta(from, to) {
  var delta = normalizeHeading(to) - normalizeHeading(from)
  while (delta > 180) delta -= 360
  while (delta < -180) delta += 360
  return delta
}

function distance(a, b) {
  var dx = (b.x || 0) - (a.x || 0)
  var dy = (b.y || 0) - (a.y || 0)
  return Math.sqrt(dx * dx + dy * dy)
}

function bearingBetween(a, b) {
  var dx = (b.x || 0) - (a.x || 0)
  var dy = (b.y || 0) - (a.y || 0)
  return normalizeHeading((Math.atan2(dx, dy) * 180) / Math.PI)
}

function segmentProgress(current, start, end) {
  var sx = end.x - start.x
  var sy = end.y - start.y
  var lengthSq = sx * sx + sy * sy
  if (!lengthSq) return 1
  var px = current.x - start.x
  var py = current.y - start.y
  return (px * sx + py * sy) / lengthSq
}

function cleanRoute(route) {
  var list = []
  for (var i = 0; i < (route || []).length; i++) {
    var point = route[i]
    if (!point) continue
    list.push({
      key: point.key || '',
      name: point.name || '',
      x: Number(point.x || 0),
      y: Number(point.y || 0)
    })
  }
  return list
}

function airportPoint(key) {
  var points = {
    checkin: { key: 'checkin', name: '值机柜台', x: 20, y: 118 },
    security: { key: 'security', name: '安检口', x: 122, y: 135 },
    gate: { key: 'gate', name: '登机口', x: -70, y: 250 }
  }
  return points[key]
}

function clonePoint(point) {
  return {
    key: point.key,
    name: point.name,
    x: point.x,
    y: point.y
  }
}

function buildAirportRoute(target) {
  var key = target || 'gate'
  if (key === 'boarding') key = 'gate'
  if (key === 'ticket') key = 'checkin'
  if (key === 'checkin') return [clonePoint(airportPoint('checkin'))]
  if (key === 'security') {
    return [
      clonePoint(airportPoint('checkin')),
      clonePoint(airportPoint('security'))
    ]
  }
  return [
    clonePoint(airportPoint('checkin')),
    clonePoint(airportPoint('security')),
    clonePoint(airportPoint('gate'))
  ]
}

function remainingAlongRoute(current, route, activeIndex) {
  if (!route.length) return 0
  var total = distance(current, route[activeIndex])
  for (var i = activeIndex + 1; i < route.length; i++) {
    total += distance(route[i - 1], route[i])
  }
  return Math.max(0, Math.round(total))
}

function turnDirection(delta) {
  if (Math.abs(delta) <= 25) return 'straight'
  return delta > 0 ? 'right' : 'left'
}

function turnText(direction) {
  if (direction === 'right') return '右转'
  if (direction === 'left') return '左转'
  return '直行'
}

function shapeClass(delta) {
  if (Math.abs(delta) <= 14) return 'guide-straight'
  if (delta > 120) return 'guide-sharp-right'
  if (delta > 0) return 'guide-turn-right'
  if (delta < -120) return 'guide-sharp-left'
  return 'guide-turn-left'
}

function arrowSymbol(direction, delta) {
  if (direction === 'straight') return '↑'
  if (direction === 'right') return Math.abs(delta) > 70 ? '↱' : '↗'
  return Math.abs(delta) > 70 ? '↰' : '↖'
}

function calculateRouteState(options) {
  var route = cleanRoute(options && options.route)
  var current = (options && options.current) || { x: 0, y: 0 }
  var heading = normalizeHeading(options && options.heading)
  var destinationName = (options && options.destinationName) || (route.length ? route[route.length - 1].name : '目的地')
  var activeIndex = clamp(Number((options && options.activeIndex) || 0), 0, Math.max(0, route.length - 1))
  var originalIndex = activeIndex

  if (!route.length) {
    return {
      activeIndex: 0,
      arrived: false,
      targetHeading: heading,
      headingDelta: 0,
      guideRotation: 0,
      guideShapeClass: 'guide-straight',
      pathOffset: 0,
      totalRemainingMeters: 0,
      bannerInstruction: '请设置目的地',
      guideText: '请先设置目的地。'
    }
  }

  while (activeIndex < route.length - 1) {
    var target = route[activeIndex]
    var start = activeIndex > 0 ? route[activeIndex - 1] : { x: 0, y: 0 }
    if (
      distance(current, target) <= WAYPOINT_RADIUS_METERS ||
      segmentProgress(current, start, target) >= 0.96
    ) {
      activeIndex += 1
    } else {
      break
    }
  }

  var targetPoint = route[activeIndex]
  var segmentRemaining = Math.max(0, Math.round(distance(current, targetPoint)))
  var totalRemaining = remainingAlongRoute(current, route, activeIndex)
  var arrived = activeIndex === route.length - 1 && segmentRemaining <= ARRIVAL_RADIUS_METERS
  var targetHeading = arrived ? heading : bearingBetween(current, targetPoint)
  var delta = angleDelta(heading, targetHeading)
  var direction = turnDirection(delta)
  var guideRotation = direction === 'straight' ? 0 : Math.round(clamp(delta * 0.38, -34, 34))
  var pathOffset = Math.round(clamp(delta * 0.2, -30, 30))
  var targetOffset = Math.round(clamp(delta * 0.15, -24, 24))
  var nextTurnDirection = 'straight'
  var nextTurnText = ''

  if (activeIndex < route.length - 1) {
    var currentBearing = bearingBetween(current, targetPoint)
    var nextBearing = bearingBetween(targetPoint, route[activeIndex + 1])
    nextTurnDirection = turnDirection(angleDelta(currentBearing, nextBearing))
    nextTurnText = turnText(nextTurnDirection)
  }

  var segmentTurnDirection = 'straight'
  if (activeIndex > originalIndex) {
    var previousStart = originalIndex > 0 ? route[originalIndex - 1] : { x: 0, y: 0 }
    var previousBearing = bearingBetween(previousStart, route[originalIndex])
    var newBearing = bearingBetween(route[activeIndex - 1], route[activeIndex])
    segmentTurnDirection = turnDirection(angleDelta(previousBearing, newBearing))
  }

  var immediateInstruction = ''
  var bannerInstruction = ''
  var guideText = ''
  if (arrived) {
    bannerInstruction = '已接近' + destinationName
    guideText = '你已接近' + destinationName + '，请留意现场标识。'
  } else if (activeIndex > originalIndex && segmentTurnDirection !== 'straight') {
    immediateInstruction = '现在' + turnText(segmentTurnDirection) + '，随后直行' + totalRemaining + '米'
    bannerInstruction = immediateInstruction
    guideText = immediateInstruction + '。'
  } else if (activeIndex < route.length - 1 && nextTurnDirection !== 'straight' && segmentRemaining <= 30) {
    bannerInstruction = '前方' + segmentRemaining + '米' + nextTurnText
    guideText = '前方' + segmentRemaining + '米' + nextTurnText + '，请提前调整方向。'
  } else if (direction === 'straight') {
    bannerInstruction = '继续直行 ' + Math.max(5, Math.min(30, segmentRemaining)) + ' 米'
    guideText = '方向正确，请继续跟随 AR 引导带前进。'
  } else {
    bannerInstruction = '请向' + (direction === 'right' ? '右' : '左') + '调整'
    guideText = '请向' + (direction === 'right' ? '右' : '左') + '调整方向，让 AR 引导带回到通道中央。'
  }

  return {
    activeIndex: activeIndex,
    destinationName: destinationName,
    justAdvanced: activeIndex > originalIndex,
    arrived: arrived,
    targetHeading: targetHeading,
    headingDelta: delta,
    turnInstruction: direction,
    segmentTurnDirection: segmentTurnDirection,
    nextTurnDirection: nextTurnDirection,
    segmentRemainingMeters: segmentRemaining,
    totalRemainingMeters: totalRemaining,
    guideRotation: guideRotation,
    guideShapeClass: shapeClass(delta),
    pathOffset: pathOffset,
    targetOffset: targetOffset,
    arrowSymbol: arrowSymbol(direction, delta),
    bannerInstruction: bannerInstruction,
    guideText: guideText,
    immediateInstruction: immediateInstruction,
    routeInstructionKey: [
      activeIndex,
      direction,
      nextTurnDirection,
      arrived ? 'arrived' : segmentRemaining
    ].join(':')
  }
}

function cloneSpeechState(state) {
  var source = state || {}
  var next = {
    arrivedSpoken: !!source.arrivedSpoken,
    lastOffRouteAt: source.lastOffRouteAt || 0,
    lastContinueAt: source.lastContinueAt || 0,
    lastContinueRemaining: source.lastContinueRemaining,
    spokenKeys: {}
  }
  var keys = source.spokenKeys || {}
  for (var key in keys) {
    if (Object.prototype.hasOwnProperty.call(keys, key)) {
      next.spokenKeys[key] = keys[key]
    }
  }
  return next
}

function speechResult(text, key, state) {
  state.spokenKeys[key] = true
  return {
    text: text,
    key: key,
    nextSpeechState: state
  }
}

function selectSpeechCue(routeState, speechState, now) {
  if (!routeState) return null
  var currentTime = now || Date.now()
  var nextState = cloneSpeechState(speechState)

  if (routeState.arrived) {
    if (nextState.arrivedSpoken) return null
    nextState.arrivedSpoken = true
    return speechResult('已接近' + (routeState.destinationName || '目的地'), 'arrived', nextState)
  }

  if (routeState.justAdvanced && routeState.segmentTurnDirection !== 'straight') {
    var advanceKey = 'advance:' + routeState.activeIndex
    if (!nextState.spokenKeys[advanceKey]) {
      return speechResult(routeState.immediateInstruction, advanceKey, nextState)
    }
  }

  if (routeState.nextTurnDirection !== 'straight') {
    var thresholds = [30, 15, 6]
    for (var i = 0; i < thresholds.length; i++) {
      var threshold = thresholds[i]
      if (routeState.segmentRemainingMeters <= threshold) {
        var turnKey = 'turn:' + routeState.activeIndex + ':' + threshold
        if (!nextState.spokenKeys[turnKey]) {
          return speechResult('前方' + routeState.segmentRemainingMeters + '米' + turnText(routeState.nextTurnDirection), turnKey, nextState)
        }
      }
    }
  }

  if (Math.abs(routeState.headingDelta) > 35 && routeState.totalRemainingMeters > ARRIVAL_RADIUS_METERS) {
    if (currentTime - nextState.lastOffRouteAt >= 10000) {
      nextState.lastOffRouteAt = currentTime
      var side = routeState.headingDelta > 0 ? '右' : '左'
      return speechResult('请向' + side + '调整方向', 'offroute:' + side + ':' + currentTime, nextState)
    }
  }

  var enoughDistance =
    nextState.lastContinueRemaining === undefined ||
    nextState.lastContinueRemaining - routeState.totalRemainingMeters >= 12
  if (routeState.turnInstruction === 'straight' && (enoughDistance || currentTime - nextState.lastContinueAt >= 15000)) {
    nextState.lastContinueAt = currentTime
    nextState.lastContinueRemaining = routeState.totalRemainingMeters
    return speechResult('继续直行，剩余约' + routeState.totalRemainingMeters + '米', 'continue:' + currentTime, nextState)
  }

  return null
}

function moveBySteps(current, heading, deltaSteps) {
  var meters = Math.max(0, Number(deltaSteps || 0)) * STEP_LENGTH_METERS
  var rad = (normalizeHeading(heading) * Math.PI) / 180
  return {
    x: (current.x || 0) + Math.sin(rad) * meters,
    y: (current.y || 0) + Math.cos(rad) * meters
  }
}

module.exports = {
  normalizeHeading: normalizeHeading,
  angleDelta: angleDelta,
  bearingBetween: bearingBetween,
  distance: distance,
  calculateRouteState: calculateRouteState,
  selectSpeechCue: selectSpeechCue,
  buildAirportRoute: buildAirportRoute,
  moveBySteps: moveBySteps
}
