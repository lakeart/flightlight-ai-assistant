// 从全局配置读取客服电话，避免硬编码
var GLOBAL_CONFIG = {}
try {
  GLOBAL_CONFIG = require('./../config') || {}
} catch (e) {
  // 配置文件可选，缺失时使用空值
}
var HELP_PHONE = GLOBAL_CONFIG.helpPhone || ''

function normalizeText(text) {
  return String(text || '').replace(/\s/g, '').toLowerCase()
}

function unknownIntent(text) {
  return {
    type: 'unknown',
    text: text || ''
  }
}

function parseOrdinal(text) {
  var value = normalizeText(text)
  var map = [
    { pattern: /第?一(趟|班|个)?|1|①/, value: 1 },
    { pattern: /第?二(趟|班|个)?|2|②/, value: 2 },
    { pattern: /第?三(趟|班|个)?|3|③/, value: 3 },
    { pattern: /第?四(趟|班|个)?|4|④/, value: 4 },
    { pattern: /第?五(趟|班|个)?|5|⑤/, value: 5 }
  ]
  for (var i = 0; i < map.length; i++) {
    if (map[i].pattern.test(value)) return map[i].value
  }
  return 0
}

function parseFlightNumber(text) {
  var match = String(text || '').toUpperCase().match(/\b[A-Z]{2}\d{3,5}\b/)
  return match ? match[0] : ''
}

function parseDepartureTime(text) {
  var match = String(text || '').match(/([01]?\d|2[0-3])[:：点时]([0-5]\d)?/)
  if (!match) return ''
  var hour = Number(match[1])
  var minute = match[2] === undefined ? 0 : Number(match[2])
  return (hour < 10 ? '0' + hour : String(hour)) + ':' + (minute < 10 ? '0' + minute : String(minute))
}

function detectFallbackIntent(text) {
  var raw = String(text || '')
  var value = normalizeText(raw)
  if (!value) return unknownIntent(raw)

  if (/重复|再说|重播/.test(value)) return { type: 'repeat' }
  if (/到达|到了|已到/.test(value)) return { type: 'arrived' }
  if (/帮助|求助|客服|电话|联系机场|人工/.test(value)) {
    return { type: 'help_phone', phone: HELP_PHONE }
  }
  if (/多久起飞|还有多久|几点起飞|起飞时间|什么时候起飞/.test(value)) {
    return { type: 'flight_countdown' }
  }
  if (/多少钱|价格|票价|几点|时间|哪家|航空|信息/.test(value) && /(第|趟|班|航班|[1-5])/.test(value)) {
    return {
      type: 'flight_detail',
      ordinal: parseOrdinal(value) || 1,
      flightNumber: parseFlightNumber(raw),
      departureTime: parseDepartureTime(raw),
      field: /多少钱|价格|票价/.test(value) ? 'price' : (/哪家|航空/.test(value) ? 'airline' : 'time')
    }
  }
  if (/选择|选中|就这|这趟|这班|航班/.test(value)) {
    var ordinal = parseOrdinal(value)
    var flightNumber = parseFlightNumber(raw)
    var departureTime = parseDepartureTime(raw)
    if (ordinal || flightNumber || departureTime) {
      return {
        type: 'select_flight',
        ordinal: ordinal,
        flightNumber: flightNumber,
        departureTime: departureTime
      }
    }
  }
  if (/安检/.test(value)) return { type: 'navigate_security', target: 'security' }
  if (/登机|登机口|gate|g18/.test(value)) return { type: 'navigate_gate', target: 'gate' }
  if (/值机|柜台|办理登机牌|checkin|check-in/.test(value)) {
    return { type: 'navigate_checkin', target: 'checkin' }
  }

  return unknownIntent(raw)
}

function normalizeIntent(candidate, fallbackText) {
  var type = candidate && candidate.type
  var allowed = {
    help_phone: true,
    navigate_checkin: true,
    navigate_security: true,
    navigate_gate: true,
    select_flight: true,
    flight_detail: true,
    flight_countdown: true,
    repeat: true,
    arrived: true,
    unknown: true
  }
  if (!allowed[type]) return unknownIntent(fallbackText)
  var next = {
    type: type
  }
  if (candidate.target) next.target = candidate.target
  if (candidate.phone) next.phone = String(candidate.phone).replace(/\D/g, '') || HELP_PHONE
  if (candidate.ordinal) next.ordinal = Number(candidate.ordinal)
  if (candidate.flightNumber) next.flightNumber = String(candidate.flightNumber).toUpperCase()
  if (candidate.departureTime) next.departureTime = String(candidate.departureTime)
  if (candidate.field) next.field = String(candidate.field)
  if (type === 'help_phone' && !next.phone) next.phone = HELP_PHONE
  return next
}

function parseAiIntent(content, fallbackText) {
  try {
    var text = String(content || '').trim()
    var match = text.match(/\{[\s\S]*\}/)
    var parsed = JSON.parse(match ? match[0] : text)
    return normalizeIntent(parsed, fallbackText)
  } catch (e) {
    return unknownIntent(fallbackText)
  }
}

function buildPrompt(text) {
  return [
    '请识别机场AR导航语音意图，只返回严格JSON。',
    'type只能是help_phone,navigate_checkin,navigate_security,navigate_gate,select_flight,flight_detail,flight_countdown,repeat,arrived,unknown。',
    '用户求助、找客服或要电话时返回help_phone，phone=02224906363。',
    '用户要去值机柜台、安检口、登机口时分别返回navigate_checkin,navigate_security,navigate_gate。',
    '用户选择或预定某趟航班时返回select_flight，并尽量给ordinal、flightNumber或departureTime。',
    '用户询问某趟航班多少钱、几点起飞、到达时间或哪家航空时返回flight_detail，并给field=price/time/airline。',
    '用户询问已选航班还有多久起飞时返回flight_countdown。',
    '用户语音：' + text
  ].join('\n')
  return [
    '请识别机场AR导航语音意图，只返回严格JSON。',
    'type只能是help_phone,navigate_checkin,navigate_security,navigate_gate,select_flight,flight_countdown,repeat,arrived,unknown。',
    '如果用户求助或要客服电话，type=help_phone, phone=02224906363。',
    '如果用户选择航班，尽量给ordinal或flightNumber。',
    '用户语音：' + text
  ].join('\n')
}

function classify(text, aiClassifier) {
  var fallback = detectFallbackIntent(text)
  if (fallback.type !== 'unknown') {
    return Promise.resolve(fallback)
  }
  if (typeof aiClassifier !== 'function') {
    return Promise.resolve(fallback)
  }
  return aiClassifier(buildPrompt(text))
    .then(function (content) {
      var aiIntent = parseAiIntent(content, text)
      return aiIntent.type === 'unknown' ? fallback : aiIntent
    })
    .catch(function () {
      return fallback
    })
}

module.exports = {
  HELP_PHONE: HELP_PHONE,
  buildPrompt: buildPrompt,
  classify: classify,
  parseAiIntent: parseAiIntent,
  detectFallbackIntent: detectFallbackIntent
}
