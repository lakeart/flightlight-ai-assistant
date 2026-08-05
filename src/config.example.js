// ============================================
// 配置文件模板 — 复制为 config.js 并填入实际值
// config.js 已被 .gitignore 排除，不会提交到仓库
// ============================================

export default {
  // vivo AI 开放平台凭证 (必填)
  // 获取方式: https://ai.vivo.com.cn
  appId: 'your_app_id_here',
  appKey: 'your_app_key_here',

  // API 域名（通常无需修改）
  apiDomain: 'https://api-ai.vivo.com.cn/v1',
  wsDomain: 'wss://api-ai.vivo.com.cn',
  asrDomain: 'https://api-ai.vivo.com.cn',

  // 航班数据代理服务地址
  flightProxyUrl: 'http://localhost:8787',

  // 机场客服电话
  helpPhone: '02224906363',

  // 是否启用代理模式
  proxyUrl: '',
  enableDirectFallback: false
}
