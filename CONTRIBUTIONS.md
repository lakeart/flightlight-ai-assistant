# 自研边界说明 / Contributions Boundary

本文档明确说明本项目中哪些部分为**自研开发**，哪些为**第三方依赖或平台服务**，便于评审者和使用者了解原创工作范围。

## 自研部分（Original Work）

以下模块为完全独立开发的原创代码，总计约 **3000 行 JavaScript**：

### 快应用客户端（src/）

| 文件 | 行数（约） | 说明 |
|------|-----------|------|
| `src/helper/apis/ai.js` | ~350 | vivo AI 平台完整接入：WebSocket 流式 ASR、HTTP LLM 对话、TTS 语音合成、重连与错误处理 |
| `src/helper/apis/flights.js` | ~80 | 航班 API 代理客户端：HTTP 请求封装、超时控制 |
| `src/helper/airportIntent.js` | ~200 | 机场领域意图分类器：基于关键词和上下文的意图匹配引擎 |
| `src/helper/arNavigation.js` | ~340 | AR 导航引擎：航位推算算法、路径点检测、方向计算、自适应语音提示逻辑、可视化引导状态机 |
| `src/helper/conversationMemory.js` | ~150 | 多轮对话记忆管理：上下文窗口、意图历史、参数补全 |
| `src/helper/flightConfig.js` | ~15 | 航班服务配置：代理地址管理 |
| `src/helper/flightFallbackData.js` | ~100 | 离线兜底航班数据：演示/断网场景的模拟航班数据 |
| `src/helper/flightResultSummary.js` | ~80 | 航班结果语音格式化：将结构化航班数据转换为自然语言播报文本 |
| `src/helper/flightStore.js` | ~120 | 航班状态管理：查询结果缓存、状态机 |
| `src/helper/flightTools.js` | ~110 | Function Calling 模式：工具定义、系统提示词构建、AI 响应解析、参数规范化 |
| `src/helper/queryRewrite.js` | ~60 | 查询改写：基于对话历史的上下文补全 |
| `src/helper/speechQueue.js` | ~150 | TTS 语音队列：防止语音播报重叠的排队管理 |
| `src/pages/*.ux` | ~300 | 3 个 UX 页面：主界面、航班列表、AR 导航界面 |
| `src/manifest.json` | ~30 | 快应用清单配置 |

### 服务端代理（server/）

| 文件 | 行数（约） | 说明 |
|------|-----------|------|
| `server/index.js` | ~120 | Express 服务入口：路由定义、中间件、错误处理 |
| `server/browser.js` | ~180 | Playwright 浏览器生命周期管理：启动、复用、优雅关闭、Chromium 路径检测 |
| `server/lib/flight-core.js` | ~250 | 核心航班搜索编排：并行抓取、结果合并、缓存查询、超时控制 |
| `server/lib/ttl-cache.js` | ~60 | TTL 内存缓存：键过期、自动清理 |
| `server/lib/provider-parser.js` | ~200 | 抓取结果解析：HTML 表格提取、字段映射、数据清洗、价格格式化 |
| `server/providers/browser-provider.js` | ~80 | 基础抓取器类：Playwright 页面操作封装 |
| `server/providers/ctrip.js` | ~200 | 携程抓取器：搜索 URL 构建、页面等待策略、DOM 选择器、反爬应对 |
| `server/providers/qunar.js` | ~200 | 去哪儿抓取器：搜索 URL 构建、动态内容加载等待、结果提取 |

### 测试（test/）

| 文件 | 说明 |
|------|------|
| `test/flight-core.test.js` | 14 个测试用例：覆盖核心搜索逻辑、缓存行为、解析器、错误处理、超时场景 |

## 第三方依赖（Third-Party Dependencies）

| 依赖 | 用途 | 许可证 |
|------|------|--------|
| Playwright | 浏览器自动化，用于抓取航班数据 | MIT |
| Express | HTTP 服务框架 | MIT |
| vivo AI 开放平台 | 大模型对话、语音识别、语音合成 | 平台服务（非开源依赖） |

## 平台服务（Platform Services）

| 服务 | 集成方式 | 说明 |
|------|---------|------|
| vivo AI 开放平台 API | HTTP + WebSocket | 自研代码负责完整的客户端实现（请求构建、流式解析、错误重试） |
| 携程 | Playwright 抓取 | 自研代码负责页面解析逻辑 |
| 去哪儿 | Playwright 抓取 | 自研代码负责页面解析逻辑 |
| 快应用运行时 | 平台 SDK | 快应用框架为华为/小米/vivo/OPPO 等手机厂商联合推出的原生小程序平台 |

## 非自研部分（Not Original Work）

- 快应用框架运行时和 SDK（平台提供）
- Node.js 运行时和标准库
- 第三方 npm 包的源代码（仅使用，未修改）

---

**自研比例**：本项目除标准框架和第三方库外，所有业务逻辑代码均为独立原创开发。
