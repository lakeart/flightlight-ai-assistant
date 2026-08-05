const CITY_CODES = {
  '北京': 'BJS', '上海': 'SHA', '广州': 'CAN', '深圳': 'SZX', '成都': 'CTU',
  '重庆': 'CKG', '杭州': 'HGH', '南京': 'NKG', '武汉': 'WUH', '西安': 'SIA',
  '天津': 'TSN', '长沙': 'CSX', '郑州': 'CGO', '昆明': 'KMG', '厦门': 'XMN',
  '青岛': 'TAO', '大连': 'DLC', '沈阳': 'SHE', '哈尔滨': 'HRB', '长春': 'CGQ',
  '济南': 'TNA', '福州': 'FOC', '南昌': 'KHN', '合肥': 'HFE', '石家庄': 'SJW',
  '太原': 'TYN', '南宁': 'NNG', '海口': 'HAK', '三亚': 'SYX', '贵阳': 'KWE',
  '兰州': 'LHW', '银川': 'INC', '西宁': 'XNN', '乌鲁木齐': 'URC', '拉萨': 'LXA',
  '呼和浩特': 'HET', '珠海': 'ZUH', '宁波': 'NGB', '温州': 'WNZ', '无锡': 'WUX',
  '桂林': 'KWL', '烟台': 'YNT', '泉州': 'JJN', '揭阳': 'SWA', '常州': 'CZX'
}

function pad2(value) {
  return value < 10 ? '0' + value : String(value)
}

function shanghaiDate(date) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  return shifted.getUTCFullYear() + '-' + pad2(shifted.getUTCMonth() + 1) + '-' + pad2(shifted.getUTCDate())
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false
  const parts = value.split('-').map(Number)
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return date.getUTCFullYear() === parts[0] && date.getUTCMonth() + 1 === parts[1] && date.getUTCDate() === parts[2]
}

function validTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')
}

function cleanCity(value) {
  return String(value || '').trim().replace(/(市|机场)$/g, '')
}

function validateSearchRequest(input, now = new Date()) {
  const origin = cleanCity(input.origin)
  const destination = cleanCity(input.destination)
  const originCode = CITY_CODES[origin]
  const destinationCode = CITY_CODES[destination]
  if (!originCode) throw new Error('Unsupported origin: ' + origin)
  if (!destinationCode) throw new Error('Unsupported destination: ' + destination)
  if (origin === destination) throw new Error('Origin and destination must differ')
  const departureDate = String(input.departure_date || '')
  if (!validDate(departureDate) || departureDate < shanghaiDate(now)) throw new Error('Invalid departure_date')
  const start = String(input.departure_time_start || '00:00')
  const end = String(input.departure_time_end || '23:59')
  if (!validTime(start) || !validTime(end) || start >= end) throw new Error('Invalid time range')
  const adults = Number(input.adults || 1)
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) throw new Error('Invalid adults')
  return {
    origin,
    destination,
    originCode,
    destinationCode,
    departure_date: departureDate,
    departure_time_start: start,
    departure_time_end: end,
    adults,
    cabin: 'economy'
  }
}

function buildProviderLinks(query) {
  const date = encodeURIComponent(query.departure_date)
  const ctrip = 'https://flights.ctrip.com/online/list/oneway-' +
    query.originCode.toLowerCase() + '-' + query.destinationCode.toLowerCase() +
    '?depdate=' + date + '&cabin=y_s_c_f&adult=' + query.adults + '&child=0&infant=0'
  const qunar = 'https://flight.qunar.com/site/oneway_list.htm?searchDepartureAirport=' +
    encodeURIComponent(query.origin) + '&searchArrivalAirport=' + encodeURIComponent(query.destination) +
    '&searchDepartureTime=' + date + '&nextNDays=0&startSearch=true&fromCode=' +
    encodeURIComponent(query.originCode) + '&toCode=' + encodeURIComponent(query.destinationCode) +
    '&from=flight_dom_search'
  return { ctrip, qunar }
}

function normalizeFlight(provider, flight) {
  const price = Number(flight.price)
  if (!flight.flightNumber || !/^([A-Z0-9]{2})\d{3,4}$/i.test(flight.flightNumber)) return null
  if (!validTime(flight.departureTime) || !validTime(flight.arrivalTime)) return null
  return {
    provider,
    flightNumber: String(flight.flightNumber).toUpperCase(),
    airline: String(flight.airline || ''),
    departureTime: flight.departureTime,
    arrivalTime: flight.arrivalTime,
    departureAirport: String(flight.departureAirport || ''),
    arrivalAirport: String(flight.arrivalAirport || ''),
    durationMinutes: Number(flight.durationMinutes || 0),
    stops: Number(flight.stops || 0),
    price: Number.isFinite(price) && price > 0 ? Math.round(price) : null,
    currency: 'CNY',
    bookingUrl: String(flight.bookingUrl || '')
  }
}

function mergeProviderResults(results) {
  const map = new Map()
  for (const result of results) {
    for (const raw of result.flights || []) {
      const flight = normalizeFlight(result.provider, raw)
      if (!flight) continue
      const key = flight.flightNumber + '|' + flight.departureTime + '|' + flight.arrivalTime
      let item = map.get(key)
      if (!item) {
        item = {
          id: key.replace(/[^A-Z0-9]/gi, '-'),
          flightNumber: flight.flightNumber,
          airline: flight.airline,
          departureTime: flight.departureTime,
          arrivalTime: flight.arrivalTime,
          departureAirport: flight.departureAirport,
          arrivalAirport: flight.arrivalAirport,
          durationMinutes: flight.durationMinutes,
          stops: flight.stops,
          lowestPrice: null,
          offers: []
        }
        map.set(key, item)
      }
      item.offers.push({
        provider: flight.provider,
        providerName: flight.provider === 'ctrip' ? '携程' : '去哪儿',
        price: flight.price,
        currency: flight.currency,
        bookingUrl: flight.bookingUrl
      })
      const prices = item.offers.map(offer => offer.price).filter(Number.isFinite)
      item.lowestPrice = prices.length ? Math.min(...prices) : null
    }
  }
  return Array.from(map.values())
    .sort((a, b) => (a.lowestPrice ?? Number.MAX_SAFE_INTEGER) - (b.lowestPrice ?? Number.MAX_SAFE_INTEGER) || a.departureTime.localeCompare(b.departureTime))
    .slice(0, 20)
}

module.exports = {
  CITY_CODES,
  validateSearchRequest,
  buildProviderLinks,
  normalizeFlight,
  mergeProviderResults
}
