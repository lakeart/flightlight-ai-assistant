const flightFallbackData = require('./flightFallbackData')

function getParam(params, key) {
  if (!params) return ''
  return String(params[key] || '').trim()
}

function buildQueryFromRouteParams(params) {
  var origin = getParam(params, 'origin')
  var destination = getParam(params, 'destination')
  var departureDate = getParam(params, 'departure_date')
  if (!origin || !destination || !departureDate) {
    return null
  }
  return {
    origin: origin,
    destination: destination,
    departure_date: departureDate,
    departure_time_start: getParam(params, 'departure_time_start') || '00:00',
    departure_time_end: getParam(params, 'departure_time_end') || '23:59',
    adults: Number(getParam(params, 'adults') || 1),
    cabin: 'economy'
  }
}

function buildFallbackFromRouteParams(params) {
  var query = buildQueryFromRouteParams(params)
  if (!query) return null
  return flightFallbackData.buildFallbackResult(query)
}

module.exports = {
  buildQueryFromRouteParams: buildQueryFromRouteParams,
  buildFallbackFromRouteParams: buildFallbackFromRouteParams
}
