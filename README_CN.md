# 航途有光 — 无障碍语音出行助手

> **VoiceGuide** — 为视障用户打造的语音优先机场导航与航班搜索助手。

[![AIGC 创新赛](https://img.shields.io/badge/竞赛-第三届AIGC创新赛-blue)](#)
[![平台](https://img.shields.io/badge/平台-快应用-brightgreen)](#)
[![许可证](https://img.shields.io/badge/许可证-MIT-yellow)](#)

## 项目简介

"航途有光"是一款基于**快应用**平台、集成 **vivo AI 开放平台**的无障碍语音助手。视障用户可以通过自然语音完成国内航班搜索、机场室内 AR 导航，全程语音闭环交互——从语音输入到语音输出，无需任何视觉操作。

本项目参加**第三届AIGC创新赛**，旨在利用 AI 生成内容技术解决真实场景下的无障碍出行难题。

## 核心功能

### 1. 语音交互闭环（ASR -> AI -> Function Calling -> TTS）

- **ASR（语音识别）**：通过 vivo AI 平台 WebSocket 流式接口采集用户语音。
- **AI 意图理解**：基于 vivo 大模型 API，配合自定义系统提示词与 Function Calling 模式，精准识别用户意图。
- **Function Calling**：AI 根据用户意图自动决定是否调用 `search_flights` 工具，提取结构化参数（出发地、目的地、日期、时间段）。
- **TTS（语音合成）**：将 AI 回复和航班结果转化为自然语音播报，内置语音队列管理，避免播报重叠。

### 2. 真实航班搜索（Playwright + 多源抓取）

- 使用 **Playwright** 自动化浏览器，从**携程**和**去哪儿**抓取实时航班数据。
- 服务端 Express 代理（端口 8787）处理浏览器自动化，返回结构化 JSON 结果。
- 实现 **TTL 缓存**（5 分钟窗口），减少重复抓取请求。
- 内置**离线兜底数据**，确保演示和断网场景下仍可正常展示。
- 搜索结果经格式化摘要处理后，通过 TTS 语音播报。

### 3. AR 室内导航（航位推算）

- 提供机场关键节点的逐步 AR 导航引导：**值机 -> 安检 -> 登机口**。
- 采用**航位推算**（步长估算）进行位置推算，无需室内 GPS。
- 实时方向修正与路径点检测，可配置到达半径。
- 自适应语音提示：转向指引、距离播报、偏离纠正、到达通知。
- 可视化 AR 引导叠加层，包含方向箭头和路径偏移指示器。

### 4. 机场意图理解

- 专项机场领域意图分类：登机牌、行李托运、休息室、天气、求助等。
- 上下文感知回复，可配置客服电话集成。
- 支持多轮对话记忆，保持交互连贯性。

## 技术栈

| 层级 | 技术 |
|------|------|
| **前端** | 快应用（QuickApp）— 类 HTML5 原生小程序 |
| **AI 平台** | vivo AI 开放平台（大模型 + ASR + TTS） |
| **后端代理** | Node.js + Express |
| **浏览器自动化** | Playwright |
| **航班数据源** | 携程、去哪儿 |
| **导航算法** | 航位推算（步长估算） |
| **测试框架** | Node.js 原生测试 (`node --test`) |

## 系统架构

```mermaid
graph TB
    subgraph QuickApp["快应用客户端"]
        UX["UX 页面\n(main/index/ar)"]
        HELPERS["Helper 模块\n(9 个模块)"]
        APIS["API 层\n(ai.js, flights.js)"]
    end

    subgraph vivo["vivo AI 平台"]
        ASR["ASR\n语音识别"]
        LLM["LLM\n意图理解+对话"]
        TTS["TTS\n语音合成"]
    end

    subgraph Server["代理服务 (Express :8787)"]
        API["航班 API"]
        CACHE["TTL 缓存"]
        PROVIDERS["抓取层\n(携程 / 去哪儿)"]
        BROWSER["浏览器管理\n(Playwright)"]
    end

    subgraph External["外部数据源"]
        CTRIP["携程"]
        QUNAR["去哪儿"]
    end

    UX -->|"语音输入"| ASR
    ASR -->|"文字"| LLM
    LLM -->|"function_call"| APIS
    APIS -->|"HTTP"| API
    API --> CACHE
    CACHE --> PROVIDERS
    PROVIDERS --> BROWSER
    BROWSER --> CTRIP
    BROWSER --> QUNAR
    API -->|"航班结果"| APIS
    APIS -->|"文本回复"| LLM
    LLM -->|"语音文本"| TTS
    TTS -->|"音频"| UX
    HELPERS --> UX
```

## 项目结构

```
export_core_ai_model_code/
├── src/
│   ├── manifest.json                 # 快应用配置文件
│   ├── config.example.js             # 配置文件模板
│   ├── helper/
│   │   ├── apis/
│   │   │   ├── ai.js                 # vivo AI 平台集成（大模型/ASR/TTS）
│   │   │   └── flights.js            # 航班 API 代理客户端
│   │   ├── airportIntent.js          # 机场领域意图分类器
│   │   ├── arNavigation.js           # AR 导航引擎（航位推算）
│   │   ├── conversationMemory.js     # 多轮对话记忆
│   │   ├── flightConfig.js           # 航班服务配置
│   │   ├── flightFallbackData.js     # 离线兜底航班数据
│   │   ├── flightResultSummary.js    # 航班结果语音格式化
│   │   ├── flightStore.js            # 航班状态管理
│   │   ├── flightTools.js            # Function Calling 模式 + 解析器
│   │   ├── queryRewrite.js           # 上下文查询改写
│   │   └── speechQueue.js            # TTS 语音队列管理
│   └── pages/                        # UX 页面（main, index, AR）
├── server/
│   ├── index.js                      # Express 服务入口
│   ├── browser.js                    # Playwright 浏览器管理
│   ├── lib/
│   │   ├── flight-core.js            # 核心航班搜索编排
│   │   ├── ttl-cache.js              # TTL 内存缓存
│   │   └── provider-parser.js        # 抓取结果解析器
│   └── providers/
│       ├── browser-provider.js       # 基础抓取器类
│       ├── ctrip.js                  # 携程抓取器
│       └── qunar.js                  # 去哪儿抓取器
├── test/
│   └── flight-core.test.js           # 航班核心测试套件（14 个测试）
├── docs/                             # 竞赛材料（PPT、视频、海报）
├── package.json
├── .gitignore
├── .env.example
├── README.md
└── README_CN.md
```

## 快速开始

### 环境要求

- **快应用开发环境**：[快应用 CLI](https://www.quickapp.cn/)，用于构建和调试
- **Node.js 18+**：代理服务器和测试套件所需
- **vivo AI 平台账号**：ASR、大模型、TTS 服务的 API 凭证

### 安装步骤

```bash
# 1. 安装服务端依赖
cd export_core_ai_model_code
npm install --ignore-scripts

# 2. 创建配置文件
cp src/config.example.js src/config.js
# 编辑 src/config.js，填入你的 vivo AI 平台凭证

# 3. 启动航班代理服务（可选，用于实时航班搜索）
node server/index.js
```

### 运行测试

```bash
# 运行航班核心测试套件
npm run test:flights
# 或
node --test test/flight-core.test.js
```

测试套件覆盖：
- 航班搜索编排（真实 API 调用）
- TTL 缓存命中/未命中行为
- 抓取结果解析
- 错误处理与超时场景

## 演示材料

以下竞赛材料存放在 `docs/` 目录中：

- **演示视频**：语音交互与 AR 导航功能的完整演示
- **路演 PPT**：竞赛答辩幻灯片
- **项目海报**：系统功能视觉概览

## 个人贡献说明

本仓库所有源代码（约 3000 行 JavaScript）均为独立开发，具体包括：

- **AI 平台集成**：通过 WebSocket 和 HTTP API 完整接入 vivo AI 平台（大模型、ASR、TTS）
- **航班搜索引擎**：基于 Playwright 的多源抓取，含 TTL 缓存、兜底数据和结构化结果解析
- **AR 导航引擎**：航位推算算法，包含步长估算、路径点检测、自适应语音提示和可视化 AR 引导
- **意图理解**：机场领域分类器和 Function Calling 模式设计
- **语音管理**：TTS 队列系统，防止语音播报重叠
- **对话记忆**：多轮上下文管理，保障交互连贯性
- **测试套件**：14 个节点测试用例，验证核心航班搜索逻辑、缓存和错误处理
- **服务端基础设施**：Express 代理服务器，模块化抓取器架构

## 第三方服务与组件

| 服务/组件 | 用途 | 说明 |
|----------|------|------|
| vivo AI 开放平台 | 大模型、ASR、TTS | 需要 API 凭证 |
| 携程 | 航班数据源 | 通过 Playwright 抓取 |
| 去哪儿 | 航班数据源 | 通过 Playwright 抓取 |
| Playwright | 浏览器自动化 | MIT 许可证 |
| Express | HTTP 服务框架 | MIT 许可证 |
| 快应用框架 | 应用运行时 | 平台 SDK |

## 已知限制

- **航班搜索**：依赖网页抓取，携程/去哪儿页面结构变更可能导致抓取失效。TTL 缓存（5 分钟）降低了请求频率，但不能保证实时准确性。
- **AR 导航**：使用航位推算（计步），而非真正的室内定位（BLE/WiFi）。精度取决于步长一致性和手机姿态稳定性。
- **平台依赖**：ASR/TTS 功能依赖 vivo AI 平台，且与快应用运行时 API 紧密耦合——无法直接移植到标准浏览器环境。
- **功能范围**：目前仅支持国内单程成人经济舱。国际航班、多城市行程尚未实现。
- **演示模式**：AR 导航使用硬编码的机场路径点进行演示。实际部署需要机场特定的地图数据。

## 许可证

[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

MIT License，详见 [LICENSE](LICENSE)。

## 仓库地址

- **GitHub**: [https://github.com/lakeart/flightlight-ai-assistant](https://github.com/lakeart/flightlight-ai-assistant)
- **Gitee**: [https://gitee.com/lakeart/flightlight-ai-assistant](https://gitee.com/lakeart/flightlight-ai-assistant)

---

**航途有光** — 让每一次飞行，都有光照亮前路。
