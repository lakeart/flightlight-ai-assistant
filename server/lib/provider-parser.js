const FIELD_ALIASES = {
  flightNumber: ['flightNo', 'flightNumber', 'flightCode', 'marketingFlightNo', 'flight_no'],
  airline: ['airlineName', 'airlineShortName', 'airline', 'carrierName'],
  departureTime: ['departureDateTime', 'departureTime', 'depTime', 'dptTime', 'takeoffTime'],
  arrivalTime: ['arrivalDateTime', 'arrivalTime', 'arrTime', 'landingTime'],
  departureAirport: ['departureAirportName', 'departureAirport', 'depAirport', 'dptAirportName'],
  arrivalAirport: ['arrivalAirportName', 'arrivalAirport', 'arrAirport', 'arrAirportName'],
  price: ['adultPrice', 'minPrice', 'salePrice', 'barePrice', 'price'],
  durationMinutes: ['durationMinutes', 'duration', 'flyTime'],
  stops: ['stops', 'stopCount', 'transferCount']
}

function flattenScalars(value, output, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 4) return
  for (const [key, child] of Object.entries(value)) {
    if (child === null || child === undefined) continue
    if (typeof child === 'string' || typeof child === 'number') {
      if (output[key] === undefined) output[key] = child
    } else if (typeof child === 'object') {
      flattenScalars(child, output, depth + 1)
    }
  }
}

function pick(flat, aliases) {
  for (const key of aliases) {
    if (flat[key] !== undefined && flat[key] !== null && flat[key] !== '') return flat[key]
  }
  return undefined
}

function timeValue(value) {
  const match = String(value || '').match(/(?:^|\s)([0-2]\d:[0-5]\d)(?::[0-5]\d)?/)
  return match ? match[1] : ''
}

function priceValue(value) {
  const match = String(value ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/)
  const price = match ? Number(match[0]) : NaN
  return Number.isFinite(price) && price >= 50 && price <= 100000 ? Math.round(price) : null
}

function candidateFromObject(value, provider, bookingUrl) {
  const flat = {}
  flattenScalars(value, flat)
  const flightNumber = String(pick(flat, FIELD_ALIASES.flightNumber) || '').toUpperCase().replace(/\s/g, '')
  const departureTime = timeValue(pick(flat, FIELD_ALIASES.departureTime))
  const arrivalTime = timeValue(pick(flat, FIELD_ALIASES.arrivalTime))
  if (!/^([A-Z0-9]{2})\d{3,4}$/.test(flightNumber) || !departureTime || !arrivalTime) return null
  return {
    provider,
    flightNumber,
    airline: String(pick(flat, FIELD_ALIASES.airline) || ''),
    departureTime,
    arrivalTime,
    departureAirport: String(pick(flat, FIELD_ALIASES.departureAirport) || ''),
    arrivalAirport: String(pick(flat, FIELD_ALIASES.arrivalAirport) || ''),
    durationMinutes: Number(pick(flat, FIELD_ALIASES.durationMinutes) || 0),
    stops: Number(pick(flat, FIELD_ALIASES.stops) || 0),
    price: priceValue(pick(flat, FIELD_ALIASES.price)),
    bookingUrl
  }
}

function extractFlightsFromPayload(payload, provider, bookingUrl) {
  const found = new Map()
  function visit(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 10) return
    const candidate = candidateFromObject(value, provider, bookingUrl)
    if (candidate) {
      const key = candidate.flightNumber + '|' + candidate.departureTime + '|' + candidate.arrivalTime
      const previous = found.get(key)
      if (!previous || (previous.price === null && candidate.price !== null)) found.set(key, candidate)
    }
    if (Array.isArray(value)) {
      for (const child of value) visit(child, depth + 1)
    } else {
      for (const child of Object.values(value)) visit(child, depth + 1)
    }
  }
  visit(payload)
  return Array.from(found.values())
}

function extractFlightsFromText(text, provider, bookingUrl) {
  const content = String(text || '').replace(/\r/g, '')
  const flightMatch = content.match(/(?:^|\s)([A-Z0-9]{2}\d{3,4})(?:\s|$)/i)
  const times = Array.from(content.matchAll(/(?:^|\s)([0-2]\d:[0-5]\d)(?:\s|$)/g)).map(match => match[1])
  if (!flightMatch || times.length < 2) return []
  const priceMatch = content.replace(/,/g, '').match(/[¥￥]\s*(\d{2,6})|(?:票价|价格)\D{0,8}(\d{2,6})/)
  const lines = content.split('\n').map(line => line.trim()).filter(Boolean)
  const airportLines = lines.filter(line => /机场/.test(line))
  const airline = (content.match(/([\u4e00-\u9fa5]{2,8}(?:航空|航))/) || [])[1] || ''
  return [{
    provider,
    flightNumber: flightMatch[1].toUpperCase(),
    airline,
    departureTime: times[0],
    arrivalTime: times[1],
    departureAirport: airportLines[0] || '',
    arrivalAirport: airportLines[1] || '',
    durationMinutes: 0,
    stops: /中转|经停/.test(content) ? 1 : 0,
    price: priceMatch ? Number(priceMatch[1] || priceMatch[2]) : null,
    bookingUrl
  }]
}

function filterFlightsByTime(flights, start, end) {
  return flights.filter(flight => flight.departureTime >= start && flight.departureTime <= end)
}

module.exports = {
  extractFlightsFromPayload,
  extractFlightsFromText,
  filterFlightsByTime
}
