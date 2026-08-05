const test = require('node:test')
const assert = require('node:assert/strict')

const queryRewrite = require('../src/helper/queryRewrite')

test('builds vivo query rewrite prompts with at most three visible turns', () => {
  const payload = queryRewrite.buildQueryRewritePayload('第二趟呢', [
    { role: 'user', content: '查询上海到北京航班' },
    { role: 'assistant', content: '为你找到3个航班' },
    { role: 'user', content: '选择第一趟' },
    { role: 'assistant', content: '已选择CA1001' },
    { role: 'user', content: '我要去登机口' },
    { role: 'assistant', content: '正在导航到登机口' },
    { role: 'user', content: '还有多久起飞' },
    { role: 'assistant', content: '还有2小时' }
  ])

  assert.deepEqual(payload.prompts[0], [
    '选择第一趟',
    '已选择CA1001',
    '我要去登机口',
    '正在导航到登机口',
    '还有多久起飞',
    '还有2小时'
  ])
  assert.deepEqual(payload.prompts[1], ['第二趟呢'])
})

test('parses successful query rewrite result and falls back for invalid responses', () => {
  assert.equal(
    queryRewrite.parseQueryRewriteResult({ code: 0, result: ['第二趟航班多少钱'] }, '第二趟呢'),
    '第二趟航班多少钱'
  )
  assert.equal(queryRewrite.parseQueryRewriteResult({ code: -9, result: [] }, '第二趟呢'), '第二趟呢')
  assert.equal(queryRewrite.parseQueryRewriteResult(null, '我要去那里'), '我要去那里')
})
