function createSpeechQueue(adapter) {
  var queue = []
  var running = false
  var paused = false
  var current = null
  var sequence = 0
  var waiters = []

  function resolveDrainIfIdle() {
    if (running || queue.length) return
    var list = waiters
    waiters = []
    for (var i = 0; i < list.length; i++) {
      list[i]()
    }
  }

  function sortQueue() {
    queue.sort(function (a, b) {
      return b.priority - a.priority || a.sequence - b.sequence
    })
  }

  function pump() {
    if (paused || running || !queue.length) {
      resolveDrainIfIdle()
      return
    }
    var item = queue.shift()
    current = item
    running = true
    var speechPromise
    try {
      speechPromise = adapter.speak(item)
    } catch (e) {
      speechPromise = Promise.reject(e)
    }
    Promise.resolve(speechPromise)
      .catch(function (err) {
        if (err && err.message) {
          console.log('[DEBUG-SPEECH-QUEUE] speak error: ' + err.message)
        }
      })
      .then(function () {
        if (current === item) current = null
        running = false
        pump()
        resolveDrainIfIdle()
      })
  }

  function enqueue(text, options) {
    if (!text) return
    var item = {
      text: text,
      priority: Number(options && options.priority ? options.priority : 1),
      sequence: ++sequence
    }
    if (options && options.interrupt && current) {
      current.cancelled = true
      if (adapter && typeof adapter.stop === 'function') {
        adapter.stop()
      }
    }
    if (options && options.clearLower) {
      queue = queue.filter(function (candidate) {
        return candidate.priority > item.priority
      })
    }
    queue.push(item)
    sortQueue()
    pump()
  }

  function pauseForRecording() {
    paused = true
    queue = []
    if (current) {
      current.cancelled = true
      if (adapter && typeof adapter.stop === 'function') {
        adapter.stop()
      }
    }
  }

  function resume() {
    paused = false
    pump()
  }

  function clear() {
    queue = []
  }

  function drain() {
    if (!running && !queue.length) return Promise.resolve()
    return new Promise(function (resolve) {
      waiters.push(resolve)
    })
  }

  function size() {
    return queue.length
  }

  return {
    enqueue: enqueue,
    pauseForRecording: pauseForRecording,
    resume: resume,
    clear: clear,
    drain: drain,
    size: size
  }
}

module.exports = {
  createSpeechQueue: createSpeechQueue
}
