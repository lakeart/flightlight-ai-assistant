function pad2(value) {
  return value < 10 ? '0' + value : String(value)
}

function formatShanghaiDate(date) {
  var shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  return shifted.getUTCFullYear() + '-' + pad2(shifted.getUTCMonth() + 1) + '-' + pad2(shifted.getUTCDate())
}

function addDays(dateText, days) {
  var parts = dateText.split('-')
  var date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + days))
  return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate())
}

function getDateContext(now) {
  var today = formatShanghaiDate(now || new Date())
  return { today: today, tomorrow: addDays(today, 1) }
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false
  var parts = value.split('-').map(Number)
  var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return date.getUTCFullYear() === parts[0] && date.getUTCMonth() + 1 === parts[1] && date.getUTCDate() === parts[2]
}

function isValidTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')
}

function normalizeParameters(parameters) {
  var source = parameters || {}
  var result = {
    origin: String(source.origin || '').trim(),
    destination: String(source.destination || '').trim(),
    departure_date: String(source.departure_date || '').trim(),
    departure_time_start: String(source.departure_time_start || '00:00').trim(),
    departure_time_end: String(source.departure_time_end || '23:59').trim(),
    adults: Number(source.adults || 1),
    cabin: 'economy'
  }
  if (!result.origin || !result.destination) throw new Error('origin and destination are required')
  if (!isValidDate(result.departure_date)) throw new Error('Invalid departure_date')
  if (!isValidTime(result.departure_time_start) || !isValidTime(result.departure_time_end)) {
    throw new Error('Invalid departure time')
  }
  if (result.departure_time_start >= result.departure_time_end) throw new Error('Invalid departure time range')
  if (!Number.isInteger(result.adults) || result.adults < 1 || result.adults > 9) throw new Error('Invalid adults')
  return result
}

function parseAssistantFlightResponse(content) {
  var text = String(content || '').trim()
  var match = text.match(/<APIs>\s*([\s\S]*?)\s*<\/APIs>/i)
  if (!match) return { type: 'message', content: text }
  var calls
  try {
    calls = JSON.parse(match[1])
  } catch (e) {
    throw new Error('Invalid Function Call JSON')
  }
  if (!Array.isArray(calls) || calls.length !== 1) throw new Error('Exactly one tool call is required')
  if (calls[0].name !== 'search_flights') throw new Error('Unsupported tool: ' + calls[0].name)
  return {
    type: 'tool_call',
    name: 'search_flights',
    parameters: normalizeParameters(calls[0].parameters),
    rawContent: text
  }
}

function buildFlightToolSystem(now) {
  var dates = getDateContext(now || new Date())
  return [
    '你是“航途有光”无障碍出行助手。当前北京时间日期是 ' + dates.today + '，明天是 ' + dates.tomorrow + '。',
    '你可以回答普通问题，也可以调用机票查询工具。仅支持中国大陆国内单程成人经济舱。',
    '如果用户没有明确出发地、目的地或出发日期，直接用简短中文追问，不要调用工具。',
    '“上午”映射为06:00-12:00，“下午”映射为12:00-18:00，“晚上”映射为18:00-23:59；未指定时间为00:00-23:59。',
    '你可以使用的工具如下:',
    '<APIs>',
    JSON.stringify([{
      name: 'search_flights',
      description: '查询中国大陆国内单程航班与机票报价',
      parameters: {
        type: 'object',
        properties: {
          origin: { type: 'string', description: '出发城市中文名，如北京' },
          destination: { type: 'string', description: '到达城市中文名，如上海' },
          departure_date: { type: 'string', description: '绝对日期，YYYY-MM-DD' },
          departure_time_start: { type: 'string', description: '最早起飞时间，HH:mm' },
          departure_time_end: { type: 'string', description: '最晚起飞时间，HH:mm' },
          adults: { type: 'integer', description: '成人数量，默认1' },
          cabin: { type: 'string', enum: ['economy'], description: '首版固定经济舱' }
        },
        required: ['origin', 'destination', 'departure_date']
      }
    }]),
    '</APIs>',
    '需要调用工具时，只输出：<APIs>[{"name":"search_flights","parameters":{...}}]</APIs>。否则直接回复用户。'
  ].join('\n')
}

module.exports = {
  getDateContext: getDateContext,
  buildFlightToolSystem: buildFlightToolSystem,
  parseAssistantFlightResponse: parseAssistantFlightResponse,
  normalizeParameters: normalizeParameters
}
