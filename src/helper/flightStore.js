var currentResult = null
var resultMap = {}
var storageEngine = undefined
var sequence = 0
var KEY_PREFIX = 'flight_result_'
var LATEST_RESULT_KEY = 'flight_latest_result'
var SELECTED_FLIGHT_KEY = 'flight_selected'
var selectedFlight = null

function loadStorage() {
  if (storageEngine !== undefined) {
    return storageEngine
  }
  try {
    storageEngine = require('@system.storage')
  } catch (e) {
    storageEngine = null
  }
  return storageEngine
}

function createResultId() {
  sequence += 1
  return KEY_PREFIX + Date.now() + '_' + sequence
}

function normalizeResult(result, resultId) {
  var next = result || {}
  next.resultId = resultId || next.resultId || createResultId()
  return next
}

function storageKey(resultId) {
  return KEY_PREFIX + resultId
}

function saveJson(key, value) {
  var storage = loadStorage()
  if (!storage || typeof storage.set !== 'function') return
  try {
    storage.set({
      key: key,
      value: JSON.stringify(value),
      fail: function (err, code) {
        console.log('[DEBUG-FLIGHT] save json fail, key=' + key + ', code=' + code + ': ' + JSON.stringify(err))
      }
    })
  } catch (e) {
    console.log('[DEBUG-FLIGHT] save json error, key=' + key + ': ' + e.message)
  }
}

function getJson(key) {
  return new Promise(function (resolve) {
    var storage = loadStorage()
    if (!storage || typeof storage.get !== 'function') {
      resolve(null)
      return
    }
    try {
      storage.get({
        key: key,
        default: '',
        success: function (value) {
          try {
            resolve(value ? JSON.parse(value) : null)
          } catch (e) {
            console.log('[DEBUG-FLIGHT] parse json fail, key=' + key + ': ' + e.message)
            resolve(null)
          }
        },
        fail: function (err, code) {
          console.log('[DEBUG-FLIGHT] get json fail, key=' + key + ', code=' + code + ': ' + JSON.stringify(err))
          resolve(null)
        }
      })
    } catch (e) {
      console.log('[DEBUG-FLIGHT] get json error, key=' + key + ': ' + e.message)
      resolve(null)
    }
  })
}

function set(result) {
  currentResult = result
  if (result && result.resultId) {
    resultMap[result.resultId] = result
  }
}

function get() {
  return currentResult
}

function save(result) {
  var next = normalizeResult(result)
  set(next)
  saveJson(LATEST_RESULT_KEY, next)
  return new Promise(function (resolve) {
    var storage = loadStorage()
    if (!storage || typeof storage.set !== 'function') {
      resolve(next.resultId)
      return
    }
    try {
      storage.set({
        key: storageKey(next.resultId),
        value: JSON.stringify(next),
        success: function () {
          resolve(next.resultId)
        },
        fail: function (err, code) {
          console.log('[DEBUG-FLIGHT] save storage fail, code=' + code + ': ' + JSON.stringify(err))
          resolve(next.resultId)
        }
      })
    } catch (e) {
      console.log('[DEBUG-FLIGHT] save storage error: ' + e.message)
      resolve(next.resultId)
    }
  })
}

function getById(resultId) {
  return new Promise(function (resolve) {
    if (!resultId) {
      resolve(null)
      return
    }
    if (resultMap[resultId]) {
      resolve(resultMap[resultId])
      return
    }
    var storage = loadStorage()
    if (!storage || typeof storage.get !== 'function') {
      resolve(null)
      return
    }
    try {
      storage.get({
        key: storageKey(resultId),
        default: '',
        success: function (value) {
          try {
            var text = value || ''
            var parsed = text ? JSON.parse(text) : null
            if (parsed) {
              resultMap[resultId] = parsed
              currentResult = parsed
            }
            resolve(parsed)
          } catch (e) {
            console.log('[DEBUG-FLIGHT] parse storage result fail: ' + e.message)
            resolve(null)
          }
        },
        fail: function (err, code) {
          console.log('[DEBUG-FLIGHT] get storage fail, code=' + code + ': ' + JSON.stringify(err))
          resolve(null)
        }
      })
    } catch (e) {
      console.log('[DEBUG-FLIGHT] get storage error: ' + e.message)
      resolve(null)
    }
  })
}

function restoreLatestResult() {
  if (currentResult && currentResult.flights) {
    return Promise.resolve(currentResult)
  }
  return getJson(LATEST_RESULT_KEY).then(function (stored) {
    if (stored && stored.flights) {
      set(stored)
      return stored
    }
    return null
  })
}

function buildRouteParams(resultId, result) {
  var query = (result && result.query) || {}
  return {
    resultId: String(resultId || ''),
    origin: String(query.origin || ''),
    destination: String(query.destination || ''),
    departure_date: String(query.departure_date || ''),
    departure_time_start: String(query.departure_time_start || '00:00'),
    departure_time_end: String(query.departure_time_end || '23:59'),
    adults: String(query.adults || 1)
  }
}

function clearMemory() {
  currentResult = null
  resultMap = {}
  selectedFlight = null
}

function clear() {
  clearMemory()
}

function resolveFlight(options) {
  var flights = (currentResult && currentResult.flights) || []
  if (!flights.length) return null
  var flight = null
  var flightNumber = options && options.flightNumber ? String(options.flightNumber).toUpperCase() : ''
  if (flightNumber) {
    for (var i = 0; i < flights.length; i++) {
      if (String(flights[i].flightNumber || '').toUpperCase() === flightNumber) {
        flight = flights[i]
        break
      }
    }
  }
  var departureTime = options && options.departureTime ? String(options.departureTime) : ''
  if (!flight && departureTime) {
    for (var j = 0; j < flights.length; j++) {
      if (String(flights[j].departureTime || '') === departureTime) {
        flight = flights[j]
        break
      }
    }
  }
  if (!flight) {
    var ordinal = Number(options && options.ordinal ? options.ordinal : 1)
    var index = Math.max(0, ordinal - 1)
    flight = flights[index] || flights[0]
  }
  return flight
}

function selectFlight(options) {
  var flight = resolveFlight(options)
  if (!flight) return null
  selectedFlight = {
    flight: flight,
    query: (currentResult && currentResult.query) || {}
  }
  saveJson(SELECTED_FLIGHT_KEY, selectedFlight)
  return flight
}

function selectFlightAsync(options) {
  if (currentResult && currentResult.flights) {
    return Promise.resolve(selectFlight(options))
  }
  return restoreLatestResult().then(function () {
    return selectFlight(options)
  })
}

function findFlight(options) {
  return resolveFlight(options)
}

function getSelectedFlight() {
  return selectedFlight
}

function restoreSelectedFlight() {
  if (selectedFlight && selectedFlight.flight) {
    return Promise.resolve(selectedFlight)
  }
  return getJson(SELECTED_FLIGHT_KEY).then(function (stored) {
    if (stored && stored.flight) {
      selectedFlight = stored
      return selectedFlight
    }
    return null
  })
}

function pad2(value) {
  return value < 10 ? '0' + value : String(value)
}

function parseBeijingDate(dateText, timeText) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText || '')) return null
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timeText || '')) return null
  return new Date(dateText + 'T' + timeText + ':00+08:00')
}

function formatDuration(minutes) {
  if (minutes <= 0) return '0分钟'
  var hours = Math.floor(minutes / 60)
  var rest = minutes % 60
  if (hours > 0 && rest > 0) return hours + '小时' + rest + '分钟'
  if (hours > 0) return hours + '小时'
  return rest + '分钟'
}

function buildSelectedFlightCountdown(now) {
  if (!selectedFlight || !selectedFlight.flight) {
    return '请先选择要参考的航班。'
  }
  var query = selectedFlight.query || {}
  var flight = selectedFlight.flight
  var departure = parseBeijingDate(query.departure_date, flight.departureTime)
  if (!departure) {
    return '当前航班缺少完整起飞日期或时间，暂时无法计算起飞倒计时。'
  }
  var current = now || new Date()
  var diffMinutes = Math.round((departure.getTime() - current.getTime()) / 60000)
  var flightName = (flight.airline || '') + (flight.flightNumber || '')
  if (diffMinutes <= 0) {
    return flightName + '预计已起飞。'
  }
  return flightName + '距离起飞约' + formatDuration(diffMinutes) + '。'
}

function buildSelectedFlightCountdownAsync(now) {
  if (selectedFlight && selectedFlight.flight) {
    return Promise.resolve(buildSelectedFlightCountdown(now))
  }
  return restoreSelectedFlight().then(function () {
    return buildSelectedFlightCountdown(now)
  })
}

function buildFlightDetailAnswer(options) {
  var flight = findFlight(options || {})
  if (!flight) {
    return '暂时没有可参考的航班，请先查询航班。'
  }
  var ordinal = Number(options && options.ordinal ? options.ordinal : 1)
  var name = (flight.airline || '') + (flight.flightNumber || '')
  var price = flight.lowestPrice ? flight.lowestPrice + '元' : '价格待确认'
  var departure = flight.departureTime || '起飞时间待确认'
  var arrival = flight.arrivalTime || '到达时间待确认'
  var prefix = '第' + ordinal + '趟航班' + name
  if (options && options.field === 'price') {
    return prefix + '最低价约' + price + '。'
  }
  if (options && options.field === 'airline') {
    return prefix + '由' + (flight.airline || '航空公司待确认') + '承运。'
  }
  if (options && options.field === 'time') {
    return prefix + departure + '起飞，' + arrival + '到达。'
  }
  return prefix + '，' + departure + '起飞，' + arrival + '到达，最低价约' + price + '。'
}

function buildFlightDetailAnswerAsync(options) {
  if (currentResult && currentResult.flights) {
    return Promise.resolve(buildFlightDetailAnswer(options))
  }
  return restoreLatestResult().then(function () {
    return buildFlightDetailAnswer(options)
  })
}

function __setStorageEngine(engine) {
  storageEngine = engine
}

module.exports = {
  set: set,
  get: get,
  save: save,
  getById: getById,
  restoreLatestResult: restoreLatestResult,
  buildRouteParams: buildRouteParams,
  selectFlight: selectFlight,
  selectFlightAsync: selectFlightAsync,
  findFlight: findFlight,
  getSelectedFlight: getSelectedFlight,
  restoreSelectedFlight: restoreSelectedFlight,
  buildSelectedFlightCountdown: buildSelectedFlightCountdown,
  buildSelectedFlightCountdownAsync: buildSelectedFlightCountdownAsync,
  buildFlightDetailAnswer: buildFlightDetailAnswer,
  buildFlightDetailAnswerAsync: buildFlightDetailAnswerAsync,
  clear: clear,
  clearMemory: clearMemory,
  __setStorageEngine: __setStorageEngine
}
