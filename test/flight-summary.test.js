const test = require('node:test')
const assert = require('node:assert/strict')

const summary = require('../src/helper/flightResultSummary')

test('builds spoken summary from the final displayed flight list', () => {
  const text = summary.buildFlightSummary({
    flights: [
      { flightNumber: 'CA1501', airline: '中国国航', departureTime: '09:10', lowestPrice: 720 },
      { flightNumber: 'MU5102', airline: '东方航空', departureTime: '07:30', lowestPrice: 560 },
      { flightNumber: 'CZ3901', airline: '南方航空', departureTime: '08:15', lowestPrice: 610 }
    ]
  })

  assert.equal(text, '为你找到3个航班，当前最低价格约560元，最低价航班为东方航空MU5102，07:30起飞，详细结果已打开。')
})

test('keeps empty result summary deterministic', () => {
  assert.equal(
    summary.buildFlightSummary({ flights: [] }),
    '暂时没有获取到可展示的航班，已为你准备携程和去哪儿的查询入口。'
  )
})

test('builds full spoken flight list with each displayed flight', () => {
  const text = summary.buildFlightListSpeech({
    flights: [
      {
        flightNumber: 'GS1001',
        airline: 'Tianjin Air',
        departureTime: '09:30',
        arrivalTime: '11:40',
        lowestPrice: 520
      },
      {
        flightNumber: 'CA1802',
        airline: 'Air China',
        departureTime: '11:10',
        arrivalTime: '13:20',
        lowestPrice: 680
      }
    ]
  })

  assert.match(text, /1/)
  assert.match(text, /GS1001/)
  assert.match(text, /09:30/)
  assert.match(text, /520/)
  assert.match(text, /2/)
  assert.match(text, /CA1802/)
  assert.match(text, /11:10/)
  assert.match(text, /680/)
  assert.match(text, /选择第一趟航班/)
  assert.match(text, /第二趟航班多少钱/)
})
