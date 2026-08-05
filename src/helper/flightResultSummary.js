function findLowestFlight(flights) {
  var best = null
  for (var i = 0; i < flights.length; i++) {
    var flight = flights[i]
    var price = Number(flight && flight.lowestPrice)
    if (!Number.isFinite(price) || price <= 0) continue
    if (!best || price < Number(best.lowestPrice)) {
      best = flight
    }
  }
  return best || flights[0] || null
}

function buildFlightSummary(result) {
  var flights = (result && result.flights) || []
  if (!flights.length) {
    return '暂时没有获取到可展示的航班，已为你准备携程和去哪儿的查询入口。'
  }
  var best = findLowestFlight(flights)
  var price = best && best.lowestPrice ? best.lowestPrice + '元' : '价格待确认'
  var name = ''
  if (best) {
    name = (best.airline || '') + (best.flightNumber || '')
  }
  var time = best && best.departureTime ? '，' + best.departureTime + '起飞' : ''
  var flightText = name ? '，最低价航班为' + name + time : ''
  return '为你找到' + flights.length + '个航班，当前最低价格约' + price + flightText + '，详细结果已打开。'
}

function flightPriceText(flight) {
  return flight && flight.lowestPrice ? flight.lowestPrice + '元' : '价格待确认'
}

function buildFlightListSpeech(result) {
  var flights = (result && result.flights) || []
  if (!flights.length) return buildFlightSummary(result)
  var parts = [
    '为你找到' + flights.length + '个航班。'
  ]
  for (var i = 0; i < flights.length; i++) {
    var flight = flights[i] || {}
    var name = (flight.airline || '') + (flight.flightNumber || '')
    var departure = flight.departureTime || '起飞时间待确认'
    var arrival = flight.arrivalTime || '到达时间待确认'
    parts.push(
      '第' + (i + 1) + '趟，' +
        name +
        '，' +
        departure +
        '起飞，' +
        arrival +
        '到达，最低价' +
        flightPriceText(flight) +
        '。'
    )
  }
  parts.push('你可以说选择第一趟航班，或者问第二趟航班多少钱。')
  return parts.join('')
}

module.exports = {
  buildFlightSummary: buildFlightSummary,
  buildFlightListSpeech: buildFlightListSpeech
}
