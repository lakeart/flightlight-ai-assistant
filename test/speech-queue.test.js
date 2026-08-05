const test = require('node:test')
const assert = require('node:assert/strict')

const speechQueue = require('../src/helper/speechQueue')

function deferred() {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

test('speech queue plays normal prompts in order', async () => {
  const played = []
  const first = deferred()
  const queue = speechQueue.createSpeechQueue({
    speak(item) {
      played.push(item.text)
      return played.length === 1 ? first.promise : Promise.resolve()
    },
    stop() {}
  })

  queue.enqueue('第一条提示', { priority: 1 })
  queue.enqueue('第二条提示', { priority: 1 })

  assert.deepEqual(played, ['第一条提示'])
  first.resolve()
  await queue.drain()
  assert.deepEqual(played, ['第一条提示', '第二条提示'])
})

test('high priority prompt interrupts current normal prompt', async () => {
  const played = []
  let stopped = 0
  const first = deferred()
  const queue = speechQueue.createSpeechQueue({
    speak(item) {
      played.push(item.text)
      return played.length === 1 ? first.promise : Promise.resolve()
    },
    stop() {
      stopped += 1
    }
  })

  queue.enqueue('普通导航提示', { priority: 1 })
  queue.enqueue('现在右转', { priority: 9, interrupt: true })
  first.resolve()
  await queue.drain()

  assert.equal(stopped, 1)
  assert.deepEqual(played, ['普通导航提示', '现在右转'])
})

test('recording start stops current speech and clears low priority prompts', async () => {
  const played = []
  let stopped = 0
  const first = deferred()
  const queue = speechQueue.createSpeechQueue({
    speak(item) {
      played.push(item.text)
      return played.length === 1 ? first.promise : Promise.resolve()
    },
    stop() {
      stopped += 1
    }
  })

  queue.enqueue('普通提示一', { priority: 1 })
  queue.enqueue('普通提示二', { priority: 1 })
  queue.pauseForRecording()
  first.resolve()
  await queue.drain()

  assert.equal(stopped, 1)
  assert.deepEqual(played, ['普通提示一'])
  assert.equal(queue.size(), 0)
})
