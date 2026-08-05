var DEFAULT_MAX_TURNS = 8
var DEFAULT_MAX_CHARS = 4000
var VISIBLE_ROLES = {
  user: true,
  assistant: true
}

function getLimit(options, key, fallback) {
  var value = options && options[key]
  return typeof value === 'number' && value > 0 ? value : fallback
}

function normalizeVisibleMessages(history) {
  var source = history || []
  var messages = []
  for (var i = 0; i < source.length; i++) {
    var item = source[i] || {}
    var role = item.role
    var content = String(item.content || '').trim()
    if (VISIBLE_ROLES[role] && content) {
      messages.push({
        role: role,
        content: content
      })
    }
  }
  return messages
}

function countChars(messages) {
  var total = 0
  for (var i = 0; i < messages.length; i++) {
    total += String(messages[i].content || '').length
  }
  return total
}

function trimHistory(history, options) {
  var maxTurns = getLimit(options, 'maxTurns', DEFAULT_MAX_TURNS)
  var maxChars = getLimit(options, 'maxChars', DEFAULT_MAX_CHARS)
  var messages = normalizeVisibleMessages(history)
  var maxMessages = maxTurns * 2

  while (messages.length > maxMessages) {
    messages.shift()
  }
  while (messages.length > 0 && countChars(messages) > maxChars) {
    messages.shift()
  }
  return messages
}

function appendTurn(history, userText, assistantText, options) {
  var next = normalizeVisibleMessages(history)
  var userContent = String(userText || '').trim()
  var assistantContent = String(assistantText || '').trim()
  if (userContent) {
    next.push({ role: 'user', content: userContent })
  }
  if (assistantContent) {
    next.push({ role: 'assistant', content: assistantContent })
  }
  return trimHistory(next, options)
}

function buildMessages(systemContent, history, userText, options) {
  var messages = [{
    role: 'system',
    content: String(systemContent || '')
  }]
  var visibleHistory = trimHistory(history, options)
  for (var i = 0; i < visibleHistory.length; i++) {
    messages.push(visibleHistory[i])
  }
  var userContent = String(userText || '').trim()
  if (userContent) {
    messages.push({ role: 'user', content: userContent })
  }
  return messages
}

module.exports = {
  trimHistory: trimHistory,
  appendTurn: appendTurn,
  buildMessages: buildMessages,
  normalizeVisibleMessages: normalizeVisibleMessages
}
