const test = require('node:test')
const assert = require('node:assert/strict')

const memory = require('../src/helper/conversationMemory')

test('builds chat messages with visible short-term history and current user text', () => {
  const messages = memory.buildMessages('system prompt', [
    { role: 'user', content: '订一张上海到北京的机票' },
    { role: 'assistant', content: '请问您计划哪天出发？' }
  ], '7月1号下午', { maxTurns: 8, maxChars: 4000 })

  assert.deepEqual(messages, [
    { role: 'system', content: 'system prompt' },
    { role: 'user', content: '订一张上海到北京的机票' },
    { role: 'assistant', content: '请问您计划哪天出发？' },
    { role: 'user', content: '7月1号下午' }
  ])
})

test('trims history to the most recent visible turns', () => {
  let history = []
  for (let i = 1; i <= 10; i++) {
    history = memory.appendTurn(history, '用户' + i, '回复' + i, {
      maxTurns: 8,
      maxChars: 4000
    })
  }

  assert.equal(history.length, 16)
  assert.equal(history[0].content, '用户3')
  assert.equal(history[15].content, '回复10')
})

test('trims oldest messages when character budget is exceeded', () => {
  const history = memory.trimHistory([
    { role: 'user', content: '一二三四五' },
    { role: 'assistant', content: '六七八九十' },
    { role: 'user', content: '十一十二' },
    { role: 'assistant', content: '十三十四' }
  ], { maxTurns: 8, maxChars: 12 })

  assert.deepEqual(history, [
    { role: 'user', content: '十一十二' },
    { role: 'assistant', content: '十三十四' }
  ])
})

test('filters function role and empty messages from history', () => {
  const history = memory.trimHistory([
    { role: 'system', content: 'hidden' },
    { role: 'function', content: '{"count":1}' },
    { role: 'user', content: '  ' },
    { role: 'assistant', content: '' },
    { role: 'user', content: '你好' },
    { role: 'assistant', content: '你好，我在。' }
  ])

  assert.deepEqual(history, [
    { role: 'user', content: '你好' },
    { role: 'assistant', content: '你好，我在。' }
  ])
})
