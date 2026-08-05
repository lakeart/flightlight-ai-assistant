const conversationMemory = require('./conversationMemory')

function buildTurns(history) {
  var messages = conversationMemory.normalizeVisibleMessages(history || [])
  var turns = []
  var pendingUser = ''
  for (var i = 0; i < messages.length; i++) {
    var item = messages[i]
    if (item.role === 'user') {
      pendingUser = item.content
    } else if (item.role === 'assistant' && pendingUser) {
      turns.push({
        q: pendingUser,
        a: item.content
      })
      pendingUser = ''
    }
  }
  return turns.slice(-3)
}

function buildQueryRewritePayload(text, history) {
  var turns = buildTurns(history)
  while (turns.length < 3) {
    turns.unshift({ q: '', a: '' })
  }
  return {
    prompts: [
      [
        turns[0].q,
        turns[0].a,
        turns[1].q,
        turns[1].a,
        turns[2].q,
        turns[2].a
      ],
      [String(text || '').trim()]
    ]
  }
}

function parseQueryRewriteResult(payload, fallbackText) {
  var fallback = String(fallbackText || '').trim()
  if (!payload || payload.code !== 0 || !payload.result || !payload.result.length) {
    return fallback
  }
  var rewritten = String(payload.result[0] || '').trim()
  return rewritten || fallback
}

module.exports = {
  buildQueryRewritePayload: buildQueryRewritePayload,
  parseQueryRewriteResult: parseQueryRewriteResult
}
