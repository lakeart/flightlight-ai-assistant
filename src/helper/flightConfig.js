// 从全局配置读取航班代理服务地址，避免硬编码内网 IP
var GLOBAL_CONFIG = {}
try {
  GLOBAL_CONFIG = require('./../config') || {}
} catch (e) {
  // 配置文件可选
}

export default {
  // 航班数据代理服务地址，通过 config.js 或环境变量注入
  proxyBaseUrl: GLOBAL_CONFIG.flightProxyUrl || 'http://localhost:8787'
}
