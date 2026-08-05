/**
 * vivo AI 大模型接口封装
 * 基于 vivo AI 开放平台 OCR/大模型接口
 */
import $fetch from '@system.fetch'
import $request from '@system.request'
const flightTools = require('./../flightTools')
const conversationMemory = require('./../conversationMemory')
const queryRewriteHelper = require('./../queryRewrite')

// 从全局配置读取 AI 平台凭证，避免硬编码敏感信息
// 在快应用中可通过 manifest.json 的 features 或页面 data 注入
// 示例：manifest.json 中配置 { "features": { "ai": { "appId": "...", "appKey": "..." } } }
var GLOBAL_CONFIG = {}
try {
  GLOBAL_CONFIG = require('./../../config') || {}
} catch (e) {
  // 配置文件可选，缺失时使用环境变量或默认空值
}

const APP_ID = GLOBAL_CONFIG.appId || ''
const APP_KEY = GLOBAL_CONFIG.appKey || ''
const DOMAIN = GLOBAL_CONFIG.apiDomain || 'https://api-ai.vivo.com.cn/v1'
const WS_DOMAIN = GLOBAL_CONFIG.wsDomain || 'wss://api-ai.vivo.com.cn'
const ASR_DOMAIN = GLOBAL_CONFIG.asrDomain || 'https://api-ai.vivo.com.cn'
// 直接请求 vivo AI API，不使用本地代理
const PROXY_URL = GLOBAL_CONFIG.proxyUrl || ''
const USE_PROXY = !!PROXY_URL
// 由于全程直连，不再使用代理降级逻辑
const ENABLE_DIRECT_FALLBACK = !!GLOBAL_CONFIG.enableDirectFallback

/**
 * 通用 fetch 封装：当前为直连模式，支持可选的代理降级
 */
function fetchWithProxyFallback(options) {
  var url = options.url
  var method = options.method || 'GET'
  var data = options.data
  var headers = options.headers || {}
  var directUrl = options.directUrl
  var directHeaders = options.directHeaders || headers

  return new Promise(function (resolve, reject) {
    $fetch.fetch({
      url: url,
      method: method,
      data: data,
      header: headers,
    })
      .then(resolve)
      .catch(function (error, code) {
        console.log(
          '[DEBUG-AI] fetch fail, code=' + code + ', error=' +
            JSON.stringify(error),
        )
        if (USE_PROXY && ENABLE_DIRECT_FALLBACK && directUrl) {
          console.log('[DEBUG-AI] proxy unavailable, attempting direct request')
          $fetch.fetch({
            url: directUrl,
            method: method,
            data: data,
            header: directHeaders,
          })
            .then(resolve)
            .catch(function (directError, directCode) {
              console.log(
                '[DEBUG-AI] direct request fail, code=' +
                  directCode +
                  ', error=' +
                  JSON.stringify(directError),
              )
              reject(directError)
            })
        } else {
          reject(error)
        }
      })
  })
}

/**
 * 生成唯一请求ID (UUID v4)
 */
function generateRequestId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

/**
 * 调用 vivo AI 大模型对话接口
 * 对应 Python: client.chat.completions.create(...)
 * - request_id 通过 URL query 参数传递 (对应 default_query)
 * - Authorization 通过 Bearer token 传递 (对应 api_key)
 * - app_id 通过 header 传递 (vivo 平台要求)
 * @param {string} text - 用户输入的文本
 * @returns {Promise} 返回大模型回复
 */
function requestChatMessages(messages, options) {
  // 提前校验：代理依赖前提是代理服务可达
  var useProxyRequest = USE_PROXY && PROXY_URL && PROXY_URL.indexOf('http') === 0
  if (USE_PROXY && !useProxyRequest && !ENABLE_DIRECT_FALLBACK) {
    return Promise.reject(new Error('TTS/Chat 代理地址 PROXY_URL 配置不正确'))
  }

  const requestId = generateRequestId()
  // request_id 作为 URL 查询参数，对应 Python 的 default_query={"request_id": requestId}
  // 开发环境用本地代理（绕过开发工具 header 过滤），真机直接调用 API
  var url
  var headers
  var directUrl
  var directHeaders
  if (useProxyRequest) {
    var targetUrl = encodeURIComponent(DOMAIN + '/chat/completions?request_id=' + requestId)
    url = PROXY_URL + '?target=' + targetUrl
    headers = {
      'Content-Type': 'application/json; charset=utf-8'
    }
    directUrl = DOMAIN + '/chat/completions?request_id=' + requestId
    directHeaders = {
      'Content-Type': 'application/json; charset=utf-8',
      'Authorization': 'Bearer ' + APP_KEY,
      'app_id': APP_ID
    }
  } else {
    url = DOMAIN + '/chat/completions?request_id=' + requestId
    headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Authorization': 'Bearer ' + APP_KEY,
      'app_id': APP_ID
    }
  }

  return new Promise((resolve, reject) => {
    fetchWithProxyFallback({
      url: url,
      method: 'POST',
      data: JSON.stringify({
        model: 'qwen3.5-plus',
        messages: messages,
        temperature: options && options.temperature !== undefined ? options.temperature : 0.7,
        max_tokens: options && options.max_tokens ? options.max_tokens : 1024,
        stream: false
      }),
      headers: headers,
      directUrl: directUrl,
      directHeaders: directHeaders
    })
      .then(function (response) {
        console.log('[DEBUG-AI] response code: ' + response.code)
        console.log('[DEBUG-AI] response data type: ' + typeof response.data)
        console.log('[DEBUG-AI] response data: ' + JSON.stringify(response.data).substring(0, 500))
        try {
          // response.data 是快应用包装对象 {code, headers, data}，实际 API 内容在 response.data.data 中
          var rawData = response.data
          var apiContent = rawData
          // 如果 data 字段是字符串，说明是快应用包装的响应
          if (rawData && rawData.data !== undefined && typeof rawData.data === 'string') {
            apiContent = rawData.data
          }
          var result = typeof apiContent === 'string' ? JSON.parse(apiContent) : apiContent

          // 检查是否为错误响应
          if (result.error_code || result.error_msg) {
            console.log('[DEBUG-AI] API error: code=' + result.error_code + ', msg=' + result.error_msg)
            reject(new Error(result.error_msg || '大模型请求失败'))
            return
          }

          // OpenAI 风格响应: result.choices 在顶层
          var choices = result.choices
          if (choices && choices.length > 0) {
            var reply = choices[0].message.content
            resolve(reply)
          } else {
            console.log('[DEBUG-AI] unexpected response format: ' + JSON.stringify(result).substring(0, 300))
            reject(new Error('大模型返回数据格式异常'))
          }
        } catch (e) {
          console.log('[DEBUG-AI] parse error: ' + e.message)
          reject(new Error('解析大模型响应失败'))
        }
      })
      .catch(function (error, code) {
        console.log('[DEBUG-AI] fetch catch, code=' + code + ', error=' + JSON.stringify(error))
        reject(error)
      })
  })
}

function chat(text) {
  return requestChatMessages([
    {
      role: 'system',
      content:
        '你是"航途有光"导航助手，专门为视障人士提供出行导航和生活帮助。请用简洁、清晰、温暖的语言回答问题，帮助用户安全出行。'
    },
    { role: 'user', content: text }
  ])
}

function chatWithFlightTools(text, history) {
  var messages = conversationMemory.buildMessages(
    flightTools.buildFlightToolSystem(new Date()),
    history,
    text,
    { maxTurns: 8, maxChars: 4000 }
  )
  return requestChatMessages(messages, { temperature: 0.2, max_tokens: 800 })
    .then(function (content) {
      var parsed = flightTools.parseAssistantFlightResponse(content)
      if (parsed.type === 'message') {
        return {
          type: 'message',
          content: parsed.content,
          messages: messages.concat([{ role: 'assistant', content: parsed.content }])
        }
      }
      return {
        type: 'tool_call',
        name: parsed.name,
        parameters: parsed.parameters,
        userText: text,
        messages: messages.concat([{ role: 'assistant', content: parsed.rawContent }])
      }
    })
}

function completeFlightTool(messages, functionResult) {
  var nextMessages = (messages || []).concat([{
    role: 'function',
    content: JSON.stringify(functionResult)
  }])
  return requestChatMessages(nextMessages, { temperature: 0.2, max_tokens: 400 })
}

function queryRewrite(text, history) {
  var fallbackText = String(text || '').trim()
  if (!fallbackText) {
    return Promise.resolve('')
  }
  var requestId = generateRequestId()
  return new Promise(function (resolve) {
    $fetch.fetch({
      url: ASR_DOMAIN + '/query_rewrite_base?requestId=' + encodeURIComponent(requestId),
      method: 'POST',
      data: JSON.stringify(queryRewriteHelper.buildQueryRewritePayload(fallbackText, history || [])),
      header: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + APP_KEY,
        app_id: APP_ID
      }
    })
      .then(function (response) {
        try {
          var payload = parseApiPayload(response)
          resolve(queryRewriteHelper.parseQueryRewriteResult(payload, fallbackText))
        } catch (e) {
          console.log('[DEBUG-AI] query rewrite parse error: ' + e.message)
          resolve(fallbackText)
        }
      })
      .catch(function (error, code) {
        console.log('[DEBUG-AI] query rewrite fail, code=' + code + ': ' + JSON.stringify(error))
        resolve(fallbackText)
      })
  })
}

function classifyAirportIntent(text) {
  return requestChatMessages([
    {
      role: 'system',
      content: [
        'Allowed types: help_phone,navigate_checkin,navigate_security,navigate_gate,select_flight,flight_detail,flight_countdown,repeat,arrived,unknown.',
        'If the user asks about a listed flight price, departure time, arrival time, airline, or details, return {"type":"flight_detail","ordinal":number,"field":"price|time|airline|all"} when possible.',
        'If the user wants to select or book a listed flight, return {"type":"select_flight","ordinal":number} when possible.',
        'If the user asks how long until the selected flight departs, return {"type":"flight_countdown"}.',
        '你是机场AR导航语音意图分类器，只能返回严格JSON，不要解释。',
        'type只能是help_phone,navigate_checkin,navigate_security,navigate_gate,select_flight,flight_countdown,repeat,arrived,unknown。',
        '用户求助、找客服或电话时返回{"type":"help_phone","phone":"02224906363"}。',
        '用户要去值机柜台、安检口、登机口时分别返回navigate_checkin,navigate_security,navigate_gate。',
        '用户选择航班时返回select_flight，并尽量给ordinal或flightNumber。',
        '用户询问航班还有多久起飞时返回flight_countdown。'
      ].join('\n')
    },
    {
      role: 'user',
      content: text
    }
  ], { temperature: 0, max_tokens: 120 })
}

/**
 * 调用 vivo AI OCR 通用识别接口
 * @param {string} imageBase64 - base64 编码的图片
 * @returns {Promise} 返回识别结果
 */
function ocr(imageBase64) {
  const requestId = generateRequestId()
  var url
  var headers
  if (USE_PROXY) {
    var ocrTargetUrl = encodeURIComponent(DOMAIN + '/ocr/general_recognition')
    url = PROXY_URL + '?target=' + ocrTargetUrl
    headers = {
      'Content-Type': 'application/x-www-form-urlencoded'
    }
  } else {
    url = DOMAIN + '/ocr/general_recognition'
    headers = {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Bearer ' + APP_KEY,
      'app_id': APP_ID
    }
  }

  return new Promise((resolve, reject) => {
    $fetch.fetch({
      url: url,
      method: 'POST',
      data: `image=${encodeURIComponent(imageBase64)}&pos=2&businessid=aigc${APP_ID}`,
      header: headers
    })
      .then(function (response) {
        try {
          const content = response.data
          const result = typeof content === 'string' ? JSON.parse(content) : content
          if (result.code === 0) {
            resolve(result.data)
          } else {
            reject(new Error(result.message || 'OCR识别失败'))
          }
        } catch (e) {
          reject(new Error('解析OCR响应失败'))
        }
      })
      .catch(function (error, code) {
        console.log(`OCR request fail, code = ${code}`)
        reject(error)
      })
  })
}

/**
 * 生成用户唯一ID
 */
function generateUserId() {
  var hex = '0123456789abcdef'
  var result = ''
  for (var i = 0; i < 32; i++) {
    result += hex.charAt(Math.floor(Math.random() * 16))
  }
  return result
}

var ASR_USER_ID = generateUserId()

function parseApiPayload(response) {
  var payload = response && response.data !== undefined ? response.data : response
  for (var i = 0; i < 3; i++) {
    if (typeof payload === 'string') {
      payload = JSON.parse(payload)
      continue
    }
    if (
      payload &&
      payload.code === 200 &&
      payload.data !== undefined &&
      payload.action === undefined
    ) {
      payload = payload.data
      continue
    }
    break
  }
  return payload
}

function checkAsrPayload(payload, stage) {
  if (!payload || payload.code !== 0) {
    var description = payload && (payload.desc || payload.message)
    throw new Error(stage + ' failed: ' + (description || 'unexpected response'))
  }
  return payload.data || {}
}

function createLasrQuery(traceId, extra) {
  var query = {
    client_version: 'unknown',
    package: 'com.example.demo',
    user_id: ASR_USER_ID,
    system_time: Date.now(),
    engineid: 'fileasrrecorder',
    requestId: traceId
  }
  for (var key in extra) {
    if (Object.prototype.hasOwnProperty.call(extra, key)) {
      query[key] = extra[key]
    }
  }
  return canonicalQueryString(query)
}

function postLasr(path, traceId, body) {
  return new Promise(function (resolve, reject) {
    $fetch.fetch({
      url: ASR_DOMAIN + path + '?' + createLasrQuery(traceId, {}),
      method: 'POST',
      data: JSON.stringify(body),
      header: {
        'Content-Type': 'application/json; charset=UTF-8',
        Authorization: 'Bearer ' + APP_KEY
      }
    })
      .then(function (response) {
        try {
          resolve(parseApiPayload(response))
        } catch (e) {
          reject(e)
        }
      })
      .catch(function (error, code) {
        console.log('[DEBUG-ASR] ' + path + ' fetch fail, code=' + code + ': ' + JSON.stringify(error))
        reject(error)
      })
  })
}

function uploadLasrAudio(uri, traceId, sessionId, audioId) {
  return new Promise(function (resolve, reject) {
    var query = createLasrQuery(traceId, {
      audio_id: audioId,
      slice_index: 0,
      'x-sessionId': sessionId
    })
    $request.upload({
      url: ASR_DOMAIN + '/lasr/upload?' + query,
      method: 'POST',
      header: {
        Authorization: 'Bearer ' + APP_KEY
      },
      files: [
        {
          filename: 'voice_input.aac',
          name: 'file',
          uri: uri,
          type: 'audio/aac'
        }
      ],
      success: function (response) {
        try {
          resolve(parseApiPayload(response))
        } catch (e) {
          reject(e)
        }
      },
      fail: function (error, code) {
        console.log('[DEBUG-ASR] /lasr/upload fail, code=' + code + ': ' + JSON.stringify(error))
        reject(error)
      }
    })
  })
}

function waitForLasrResult(traceId, sessionId, taskId, attempt) {
  if (attempt >= 40) {
    return Promise.reject(new Error('ASR progress timeout'))
  }
  return postLasr('/lasr/progress', traceId, {
    task_id: taskId,
    'x-sessionId': sessionId
  }).then(function (payload) {
    var data = checkAsrPayload(payload, 'ASR progress')
    console.log('[DEBUG-ASR] progress: ' + data.progress)
    if (data.progress >= 100) {
      return postLasr('/lasr/result', traceId, {
        task_id: taskId,
        'x-sessionId': sessionId
      })
    }
    return new Promise(function (resolve) {
      setTimeout(resolve, 750)
    }).then(function () {
      return waitForLasrResult(traceId, sessionId, taskId, attempt + 1)
    })
  })
}

/**
 * Transcribe a short AAC recording through vivo LASR.
 * The page limits recording to 60 seconds, so a single upload slice is enough.
 */
function asr(uri) {
  if (!uri) {
    return Promise.reject(new Error('ASR audio uri is empty'))
  }

  var traceId = generateRequestId()
  var sessionId = generateRequestId()
  console.log('[DEBUG-ASR] create audio, uri=' + uri)

  return postLasr('/lasr/create', traceId, {
    audio_type: 'auto',
    'x-sessionId': sessionId,
    slice_num: 1
  })
    .then(function (payload) {
      var audioId = checkAsrPayload(payload, 'ASR create').audio_id
      if (!audioId) throw new Error('ASR create returned no audio_id')
      console.log('[DEBUG-ASR] upload audio, audio_id=' + audioId)
      return uploadLasrAudio(uri, traceId, sessionId, audioId).then(function (uploadPayload) {
        checkAsrPayload(uploadPayload, 'ASR upload')
        return audioId
      })
    })
    .then(function (audioId) {
      console.log('[DEBUG-ASR] run transcription')
      return postLasr('/lasr/run', traceId, {
        audio_id: audioId,
        'x-sessionId': sessionId
      })
    })
    .then(function (payload) {
      var taskId = checkAsrPayload(payload, 'ASR run').task_id
      if (!taskId) throw new Error('ASR run returned no task_id')
      return waitForLasrResult(traceId, sessionId, taskId, 0)
    })
    .then(function (payload) {
      var result = checkAsrPayload(payload, 'ASR result').result || []
      var text = ''
      for (var i = 0; i < result.length; i++) {
        text += result[i].onebest || ''
      }
      return text
    })
}

/**
 * 将 PCM 数据转换为 WAV 格式
 */
function writeString(view, offset, string) {
  for (var i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i))
  }
}

function pcmToWav(pcmBytes, sampleRate) {
  var buffer = new ArrayBuffer(44 + pcmBytes.length)
  var view = new DataView(buffer)

  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + pcmBytes.length, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(view, 36, 'data')
  view.setUint32(40, pcmBytes.length, true)

  var offset = 44
  for (var i = 0; i < pcmBytes.length; i++) {
    view.setUint8(offset + i, pcmBytes[i])
  }

  return buffer
}

function base64ToArrayBuffer(base64) {
  var binaryString = decodeBase64(base64)
  var len = binaryString.length
  var bytes = new Uint8Array(len)
  for (var i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes.buffer
}

function arrayBufferToBase64(buffer) {
  var bytes = new Uint8Array(buffer)
  var binary = ''
  for (var i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return encodeBase64(binary)
}

function encodeUtf8ToBase64(text) {
  try {
    var utf8 = unescape(encodeURIComponent(text))
    return encodeBase64(utf8)
  } catch (e) {
    return encodeBase64(text)
  }
}

function decodeBase64(input) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  var str = input.replace(/[^A-Za-z0-9+/=]/g, '')
  var output = ''
  for (var i = 0; i < str.length; i += 4) {
    var enc1 = chars.indexOf(str.charAt(i))
    var enc2 = chars.indexOf(str.charAt(i + 1))
    var enc3 = str.charAt(i + 2) === '=' ? 64 : chars.indexOf(str.charAt(i + 2))
    var enc4 = str.charAt(i + 3) === '=' ? 64 : chars.indexOf(str.charAt(i + 3))
    var chr1 = (enc1 << 2) | (enc2 >> 4)
    var chr2 = ((enc2 & 15) << 4) | (enc3 >> 2)
    var chr3 = ((enc3 & 3) << 6) | enc4

    output += String.fromCharCode(chr1)
    if (enc3 !== 64) output += String.fromCharCode(chr2)
    if (enc4 !== 64) output += String.fromCharCode(chr3)
  }
  return output
}

function encodeBase64(input) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/='
  var output = ''
  var i = 0
  while (i < input.length) {
    var chr1 = input.charCodeAt(i++)
    var chr2 = input.charCodeAt(i++)
    var chr3 = input.charCodeAt(i++)
    if (chr1 > 0xff || chr2 > 0xff || chr3 > 0xff) {
      throw new Error('Invalid character found')
    }
    var enc1 = chr1 >> 2
    var enc2 = ((chr1 & 3) << 4) | (chr2 >> 4)
    var enc3 = ((chr2 & 15) << 2) | (chr3 >> 6)
    var enc4 = chr3 & 63

    if (isNaN(chr2)) {
      enc3 = 64
      enc4 = 64
    } else if (isNaN(chr3)) {
      enc4 = 64
    }
    output +=
      chars.charAt(enc1) +
      chars.charAt(enc2) +
      chars.charAt(enc3) +
      chars.charAt(enc4)
  }
  return output
}

function loadWebSocketEngine() {
  try {
    var module = require('@system.websocketfactory')
    console.log('[DEBUG-TTS] loaded websocket module: @system.websocketfactory')
    return {
      type: '@system.websocketfactory',
      module: module
    }
  } catch (e) {
    console.log('[DEBUG-TTS] require @system.websocketfactory failed: ' + e.message)
  }

  try {
    var module = require('@system.websocket')
    console.log('[DEBUG-TTS] loaded websocket module: @system.websocket')
    return {
      type: '@system.websocket',
      module: module
    }
  } catch (e) {
    console.log('[DEBUG-TTS] require @system.websocket failed: ' + e.message)
  }

  if (typeof WebSocket !== 'undefined') {
    console.log('[DEBUG-TTS] using global WebSocket')
    return {
      type: 'global',
      module: WebSocket
    }
  }
  return null
}

function createWebSocket(engine, url, headers) {
  if (!engine) {
    return null
  }

  var wsModule = engine.module
  var headerOptions = headers || {}

  if (typeof wsModule.create === 'function') {
    return wsModule.create({
      url: url,
      header: headerOptions
    })
  }

  if (typeof wsModule.WebSocket === 'function') {
    return new wsModule.WebSocket(url)
  }

  if (typeof wsModule.default === 'function') {
    return new wsModule.default(url)
  }

  if (typeof wsModule.connect === 'function') {
    return wsModule.connect(url)
  }

  if (typeof wsModule.open === 'function') {
    return wsModule.open(url)
  }

  if (typeof wsModule === 'function') {
    return new wsModule(url)
  }

  console.log('[DEBUG-TTS] createWebSocket could not build socket for engine type:', engine.type)
  return null
}

function closeWebSocket(socket) {
  if (!socket) {
    return
  }
  if (typeof socket.close === 'function') {
    try {
      socket.close({
        code: 1000,
        reason: 'normal closure'
      })
    } catch (e) {
      try {
        socket.close()
      } catch (err) {
        console.log('[DEBUG-TTS] socket close failed: ' + err.message)
      }
    }
  }
}

function sendWebSocketData(socket, payload, success, fail, useObjectPayload) {
  if (!socket || !payload) {
    return
  }
  if (typeof socket.send === 'function') {
    try {
      if (useObjectPayload) {
        socket.send({
          data: payload,
          success: success,
          fail: fail
        })
      } else {
        socket.send(payload)
        if (typeof success === 'function') {
          success()
        }
      }
    } catch (e) {
      if (typeof fail === 'function') {
        fail(e)
      }
    }
  }
}

/**
 * Call vivo TTS API via WebSocket.
 * @param {string} text - text to synthesize
 * @param {string} vcn - voice name (default: xiaofu)
 * @param {number} speed - speed 0-100 (default: 50)
 * @param {number} volume - volume 1-100 (default: 50)
 * @returns {Promise} returns { audio(base64), format, sample_rate, bits, channels }
 */
function tts(text, vcn, speed, volume) {
  return new Promise(function (resolve, reject) {
    if (!text || !text.trim()) {
      reject(new Error('TTS text is empty'))
      return
    }

    var websocketEngine = loadWebSocketEngine()
    if (!websocketEngine) {
      reject(new Error('TTS websocket module unavailable'))
      return
    }

    var query = {
      engineid: 'short_audio_synthesis_jovi',
      system_time: Math.floor(Date.now() / 1000),
      user_id: generateUserId(),
      model: 'unknown',
      product: 'unknown',
      package: 'unknown',
      client_version: 'unknown',
      system_version: 'unknown',
      sdk_version: 'unknown',
      android_version: 'unknown',
      requestId: generateRequestId()
    }
    var websocketUrl = WS_DOMAIN + '/tts?' + canonicalQueryString(query)
    var socket = null
    var pcmChunks = []
    var rawAudioChunks = []
    var isSettled = false
    var hasSentRequest = false
    var timeoutTimer = null
    var ttsRequestPayload = JSON.stringify({
      aue: 0,
      auf: 'audio/L16;rate=24000',
      vcn: vcn || 'xiaofu',
      speed: speed || 50,
      volume: volume || 50,
      sfl: 1,
      text: encodeUtf8ToBase64(text),
      encoding: 'utf8',
      reqId: Date.now()
    })

    function clearTtsTimer() {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer)
        timeoutTimer = null
      }
    }

    function finishError(message) {
      if (isSettled) return
      isSettled = true
      clearTtsTimer()
      closeWebSocket(socket)
      reject(new Error(message))
    }

    function finishAudio(wavBase64) {
      if (isSettled) return
      isSettled = true
      clearTtsTimer()
      closeWebSocket(socket)
      resolve({ audio: wavBase64 })
    }

    function tryParseJson(value) {
      try {
        return JSON.parse(value)
      } catch (e) {
        return null
      }
    }

    function toUint8Array(payloadData) {
      if (payloadData instanceof ArrayBuffer) {
        return new Uint8Array(payloadData)
      }
      if (ArrayBuffer.isView(payloadData)) {
        return new Uint8Array(
          payloadData.buffer,
          payloadData.byteOffset || 0,
          payloadData.byteLength
        )
      }
      return null
    }

    function assembleWavBase64(chunks) {
      var totalLength = 0
      for (var i = 0; i < chunks.length; i++) {
        totalLength += chunks[i].length
      }
      if (totalLength === 0) return ''

      var audioBytes = new Uint8Array(totalLength)
      var offset = 0
      for (var j = 0; j < chunks.length; j++) {
        audioBytes.set(chunks[j], offset)
        offset += chunks[j].length
      }

      if (
        audioBytes.length >= 4 &&
        audioBytes[0] === 0x52 &&
        audioBytes[1] === 0x49 &&
        audioBytes[2] === 0x46 &&
        audioBytes[3] === 0x46
      ) {
        return arrayBufferToBase64(audioBytes.buffer)
      }
      return arrayBufferToBase64(pcmToWav(audioBytes, 24000))
    }

    try {
      var socketHeaders = {
        Authorization: 'Bearer ' + APP_KEY,
        'X-AI-GATEWAY-SIGNATURE': 'developers-aigc'
      }
      console.log('[DEBUG-TTS] websocket url:', websocketUrl)
      console.log('[DEBUG-TTS] websocket header keys:', Object.keys(socketHeaders))

      socket = createWebSocket(websocketEngine, websocketUrl, socketHeaders)
      if (!socket) {
        finishError('Unable to create TTS websocket connection')
        return
      }

      timeoutTimer = setTimeout(function () {
        finishError('TTS websocket timeout')
      }, 25000)

      socket.onopen = function () {
        console.log('[DEBUG-TTS] websocket opened')
      }

      socket.onmessage = function (event) {
        if (isSettled) return
        try {
          var payloadData = event && event.data !== undefined ? event.data : event
          if (payloadData && payloadData.data !== undefined) {
            payloadData = payloadData.data
          }

          var payload = null
          if (typeof payloadData === 'string') {
            payload = tryParseJson(payloadData)
          } else {
            var uint8 = toUint8Array(payloadData)
            if (uint8) {
              var candidate = String.fromCharCode.apply(null, uint8)
              payload = tryParseJson(candidate)
              if (!payload) {
                rawAudioChunks.push(uint8)
                console.log('[DEBUG-TTS] websocket raw audio chunk received', uint8.length)
                return
              }
            }
          }

          console.log('[DEBUG-TTS] websocket message received', payload)
          if (
            payload &&
            payload.error_code === 0 &&
            payload.error_msg === 'connect success'
          ) {
            if (!hasSentRequest) {
              hasSentRequest = true
              sendWebSocketData(socket, ttsRequestPayload, function () {
                console.log('[DEBUG-TTS] websocket send success')
              }, function (err) {
                console.log('[DEBUG-TTS] websocket send fail: ' + JSON.stringify(err))
                finishError('TTS websocket send failed')
              }, websocketEngine.type === '@system.websocketfactory')
            }
            return
          }

          if (payload && payload.error_code !== undefined && payload.error_code !== 0) {
            finishError(payload.error_msg || 'TTS websocket returned error')
            return
          }

          var responseData = payload && (payload.data || payload)
          if (!responseData) return

          if (responseData.audio) {
            var chunk = new Uint8Array(base64ToArrayBuffer(responseData.audio))
            console.log('[DEBUG-TTS] websocket audio chunk received', chunk.length)
            pcmChunks.push(chunk)
          }

          if (responseData.status == 2) {
            var wavBase64 = assembleWavBase64(pcmChunks)
            if (!wavBase64) {
              finishError('TTS websocket returned no audio')
              return
            }
            finishAudio(wavBase64)
          }
        } catch (err) {
          console.log('[DEBUG-TTS] websocket message error: ' + err.message)
          finishError('Failed to parse TTS websocket message')
        }
      }

      socket.onerror = function (err) {
        console.log('[DEBUG-TTS] websocket error: ' + JSON.stringify(err))
        finishError('TTS websocket connection failed')
      }

      socket.onclose = function (event) {
        console.log('[DEBUG-TTS] websocket closed, code=' + (event && event.code))
        if (isSettled) return
        var wavBase64 = assembleWavBase64(rawAudioChunks)
        if (wavBase64) {
          finishAudio(wavBase64)
        } else {
          finishError('TTS websocket closed without audio')
        }
      }
    } catch (e) {
      console.log('[DEBUG-TTS] websocket init error: ' + e.message)
      finishError('Failed to initialize TTS websocket')
    }
  })
}
/**
 * HMAC-SHA256 签名帮助函数
 */
function utf8Encode(str) {
  return unescape(encodeURIComponent(str))
}

function toHex(bytes) {
  var hex = ''
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i]
    hex += (b >>> 4).toString(16)
    hex += (b & 0x0f).toString(16)
  }
  return hex
}

function sha256(message) {
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]

  var utf8 = utf8Encode(message)
  var words = []
  for (var i = 0; i < utf8.length; i++) {
    words[i >> 2] |= utf8.charCodeAt(i) << (24 - (i % 4) * 8)
  }
  var bitLength = utf8.length * 8
  words[bitLength >> 5] |= 0x80 << (24 - (bitLength % 32))
  words[((bitLength + 64 >> 9) << 4) + 15] = bitLength

  var H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]

  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount))
  }

  function safeAdd(x, y) {
    var lsw = (x & 0xffff) + (y & 0xffff)
    var msw = (x >>> 16) + (y >>> 16) + (lsw >>> 16)
    return (msw << 16) | (lsw & 0xffff)
  }

  for (var j = 0; j < words.length; j += 16) {
    var w = words.slice(j, j + 16)
    for (var i = 16; i < 64; i++) {
      var s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      var s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = safeAdd(safeAdd(safeAdd(w[i - 16], s0), w[i - 7]), s1)
    }

    var a = H[0]
    var b = H[1]
    var c = H[2]
    var d = H[3]
    var e = H[4]
    var f = H[5]
    var g = H[6]
    var h = H[7]

    for (var i = 0; i < 64; i++) {
      var S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)
      var ch = (e & f) ^ (~e & g)
      var temp1 = safeAdd(safeAdd(safeAdd(safeAdd(h, S1), ch), K[i]), w[i])
      var S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)
      var maj = (a & b) ^ (a & c) ^ (b & c)
      var temp2 = safeAdd(S0, maj)

      h = g
      g = f
      f = e
      e = safeAdd(d, temp1)
      d = c
      c = b
      b = a
      a = safeAdd(temp1, temp2)
    }

    H[0] = safeAdd(H[0], a)
    H[1] = safeAdd(H[1], b)
    H[2] = safeAdd(H[2], c)
    H[3] = safeAdd(H[3], d)
    H[4] = safeAdd(H[4], e)
    H[5] = safeAdd(H[5], f)
    H[6] = safeAdd(H[6], g)
    H[7] = safeAdd(H[7], h)
  }

  var hex = ''
  for (var i = 0; i < H.length; i++) {
    hex += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8)
  }
  return hex
}

function hmacSha256Hex(key, data) {
  var blocksize = 64
  var keyBytes = utf8Encode(key)
  if (keyBytes.length > blocksize) {
    keyBytes = hexToBinaryString(sha256(keyBytes))
  }
  while (keyBytes.length < blocksize) {
    keyBytes += '\0'
  }

  var oKeyPad = ''
  var iKeyPad = ''
  for (var i = 0; i < blocksize; i++) {
    var keyChar = keyBytes.charCodeAt(i)
    oKeyPad += String.fromCharCode(keyChar ^ 0x5c)
    iKeyPad += String.fromCharCode(keyChar ^ 0x36)
  }

  return sha256(oKeyPad + hexToBinaryString(sha256(iKeyPad + data)))
}

function hexToBinaryString(hex) {
  var str = ''
  for (var i = 0; i < hex.length; i += 2) {
    str += String.fromCharCode(parseInt(hex.substr(i, 2), 16))
  }
  return str
}

function canonicalQueryString(query) {
  var pairs = []
  for (var key in query) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(query[key]))
    }
  }
  return pairs.sort().join('&')
}

function generateXGatewaySignature(query, timestamp, nonce) {
  var queryString = canonicalQueryString(query)
  var signingString =
    'GET\n/tts\n' +
    queryString +
    '\n' +
    APP_ID +
    '\n' +
    timestamp +
    '\n' +
    'x-ai-gateway-app-id:' +
    APP_ID +
    '\n' +
    'x-ai-gateway-timestamp:' +
    timestamp +
    '\n' +
    'x-ai-gateway-nonce:' +
    nonce
  var signatureHex = hmacSha256Hex(APP_KEY, signingString)
  return encodeBase64(hexToBinaryString(signatureHex))
}

export default {
  chat,
  chatWithFlightTools,
  completeFlightTool,
  queryRewrite,
  classifyAirportIntent,
  ocr,
  asr,
  tts,
  APP_ID,
  APP_KEY
}
