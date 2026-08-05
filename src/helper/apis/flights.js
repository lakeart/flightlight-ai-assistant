import $fetch from '@system.fetch'
import flightConfig from './../flightConfig'

function parseResponse(response) {
  var payload = response && response.data !== undefined ? response.data : response
  for (var i = 0; i < 3; i++) {
    if (typeof payload === 'string') {
      payload = JSON.parse(payload)
      continue
    }
    if (payload && payload.data !== undefined && payload.code === 200) {
      payload = payload.data
      continue
    }
    break
  }
  return payload
}

function search(parameters) {
  return new Promise(function (resolve, reject) {
    $fetch.fetch({
      url: flightConfig.proxyBaseUrl + '/api/flights/search',
      method: 'POST',
      data: JSON.stringify(parameters),
      header: {
        'Content-Type': 'application/json; charset=utf-8'
      }
    }).then(function (response) {
      try {
        var payload = parseResponse(response)
        if (!payload || payload.code !== 0) {
          reject(new Error((payload && payload.message) || '航班代理返回异常'))
          return
        }
        resolve(payload)
      } catch (e) {
        reject(new Error('解析航班查询结果失败'))
      }
    }).catch(function (error, code) {
      console.log('[DEBUG-FLIGHT] proxy fail, code=' + code + ': ' + JSON.stringify(error))
      reject(error instanceof Error ? error : new Error('无法连接航班查询服务'))
    })
  })
}

export default { search }
