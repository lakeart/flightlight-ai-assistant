# VoiceGuide — Accessible Voice Travel Assistant

> **航途有光** — An accessible, voice-first airport navigation and flight search assistant designed for visually impaired travelers.

[![AIGC Innovation Competition](https://img.shields.io/badge/Competition-3rd%20AIGC%20Innovation-blue)](#)
[![Platform](https://img.shields.io/badge/Platform-QuickApp-brightgreen)](#)
[![License](https://img.shields.io/badge/License-MIT-yellow)](#)

## Overview

VoiceGuide is a **barrier-free voice assistant** built on the QuickApp (快应用) platform, integrated with the **vivo AI open platform**. It enables visually impaired users to search for real domestic flights, receive step-by-step AR indoor navigation within airports, and interact entirely through natural voice — forming a closed loop from speech input to speech output.

This project was developed for the **3rd AIGC Innovation Competition** (第三届AIGC创新赛), aiming to leverage AI-generated content technologies to address real-world accessibility challenges.

## Core Features

### 1. Voice Interaction Loop (ASR -> AI -> Function Calling -> TTS)

- **ASR (Automatic Speech Recognition)**: Captures user voice via vivo AI platform's WebSocket streaming API.
- **AI Intent Understanding**: Powered by vivo's LLM API with custom system prompts and Function Calling schemas.
- **Function Calling**: The AI decides when to invoke `search_flights` based on user intent, extracting structured parameters (origin, destination, date, time range).
- **TTS (Text-to-Speech)**: Converts AI responses and flight results back to natural speech, supporting speech queue management to avoid overlapping announcements.

### 2. Real-Time Flight Search (Playwright + Multi-Source)

- Uses **Playwright** to scrape live flight data from **Ctrip (携程)** and **Qunar (去哪儿)**.
- Server-side Express proxy (port 8787) handles browser automation and returns structured JSON results.
- Implements **TTL caching** (5-minute window) to reduce redundant scraping.
- Includes **fallback data** for offline/demo scenarios.
- Results are summarized into a concise speech-friendly format before TTS playback.

### 3. AR Indoor Navigation (Dead Reckoning)

- Provides step-by-step AR guidance through airport checkpoints: **Check-in -> Security -> Gate**.
- Uses **dead reckoning** with step-count-based position estimation (no GPS required indoors).
- Real-time heading correction and waypoint detection with configurable arrival radius.
- Adaptive speech cues: turn instructions, distance announcements, off-route correction, and arrival notifications.
- Visual AR guide overlay with directional arrows and path offset indicators.

### 4. Airport Intent Understanding

- Specialized airport domain intent classification: boarding pass, baggage check, lounge access, weather, help, etc.
- Context-aware responses with configurable help phone integration.
- Supports multi-turn conversation memory for coherent interactions.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | QuickApp (快应用) — HTML5-like native mini-app |
| **AI Platform** | vivo AI Open Platform (LLM + ASR + TTS) |
| **Backend Proxy** | Node.js + Express |
| **Browser Automation** | Playwright |
| **Flight Data Sources** | Ctrip (携程), Qunar (去哪儿) |
| **Navigation** | Dead Reckoning (step-length based) |
| **Testing** | Node.js native test runner (`node --test`) |

## System Architecture

```mermaid
graph TB
    subgraph QuickApp["QuickApp (快应用)"]
        UX["UX Pages\n(main/index/ar)"]
        HELPERS["Helper Modules\n(9 modules)"]
        APIS["API Layer\n(ai.js, flights.js)"]
    end

    subgraph vivo["vivo AI Platform"]
        ASR["ASR\n(Speech-to-Text)"]
        LLM["LLM\n(Intent + Chat)"]
        TTS["TTS\n(Text-to-Speech)"]
    end

    subgraph Server["Proxy Server (Express :8787)"]
        API["Flight API"]
        CACHE["TTL Cache"]
        PROVIDERS["Provider Layer\n(Ctrip / Qunar)"]
        BROWSER["Browser Manager\n(Playwright)"]
    end

    subgraph External["External Sources"]
        CTRIP["Ctrip (携程)"]
        QUNAR["Qunar (去哪儿)"]
    end

    UX -->|"voice input"| ASR
    ASR -->|"text"| LLM
    LLM -->|"function_call"| APIS
    APIS -->|"HTTP"| API
    API --> CACHE
    CACHE --> PROVIDERS
    PROVIDERS --> BROWSER
    BROWSER --> CTRIP
    BROWSER --> QUNAR
    API -->|"flight results"| APIS
    APIS -->|"text response"| LLM
    LLM -->|"speech text"| TTS
    TTS -->|"audio"| UX
    HELPERS --> UX
```

## Project Structure

```
export_core_ai_model_code/
├── src/
│   ├── manifest.json                 # QuickApp manifest
│   ├── config.example.js             # Configuration template
│   ├── helper/
│   │   ├── apis/
│   │   │   ├── ai.js                 # vivo AI platform integration (LLM/ASR/TTS)
│   │   │   └── flights.js            # Flight API proxy client
│   │   ├── airportIntent.js          # Airport domain intent classifier
│   │   ├── arNavigation.js           # AR navigation engine (dead reckoning)
│   │   ├── conversationMemory.js     # Multi-turn conversation memory
│   │   ├── flightConfig.js           # Flight service configuration
│   │   ├── flightFallbackData.js     # Offline fallback flight data
│   │   ├── flightResultSummary.js    # Flight results to speech formatter
│   │   ├── flightStore.js            # Flight state management
│   │   ├── flightTools.js            # Function Calling schema + parser
│   │   ├── queryRewrite.js           # Query rewrite for context
│   │   └── speechQueue.js            # TTS speech queue manager
│   └── pages/                        # UX pages (main, index, AR)
├── server/
│   ├── index.js                      # Express server entry
│   ├── browser.js                    # Playwright browser manager
│   ├── lib/
│   │   ├── flight-core.js            # Core flight search orchestrator
│   │   ├── ttl-cache.js              # TTL in-memory cache
│   │   └── provider-parser.js        # Provider result parser
│   └── providers/
│       ├── browser-provider.js       # Base provider class
│       ├── ctrip.js                  # Ctrip scraper
│       └── qunar.js                  # Qunar scraper
├── test/
│   └── flight-core.test.js           # Flight core test suite (14 tests)
├── docs/                             # Competition materials (PPT, video, poster)
├── package.json
├── .gitignore
├── .env.example
├── README.md
└── README_CN.md
```

## Quick Start

### Prerequisites

- **QuickApp Development Environment**: [QuickApp CLI](https://www.quickapp.cn/) for building and debugging
- **Node.js 18+**: Required for the proxy server and test suite
- **vivo AI Platform Account**: API credentials for ASR, LLM, and TTS services

### Setup

```bash
# 1. Install server dependencies
cd export_core_ai_model_code
npm install --ignore-scripts

# 2. Create configuration
cp src/config.example.js src/config.js
# Edit src/config.js with your vivo AI platform credentials

# 3. Start the flight proxy server (optional, for live flight search)
node server/index.js
```

### Running Tests

```bash
# Run the flight core test suite
npm run test:flights
# or
node --test test/flight-core.test.js
```

The test suite covers:
- Flight search orchestration (real API calls)
- TTL cache hit/miss behavior
- Provider result parsing
- Error handling and timeout scenarios

## Demo Materials

The following competition materials are available in the `docs/` directory:

- **Demo Video**: Full walkthrough of the voice interaction and AR navigation features
- **Presentation Slides**: Competition pitch deck
- **Project Poster**: Visual overview of the system

## My Contributions

All source code in this repository (~3000 lines of JavaScript) was independently developed, including:

- **AI Integration**: Full integration with vivo AI platform (LLM, ASR, TTS) via WebSocket and HTTP APIs
- **Flight Search Engine**: Playwright-based multi-source scraping with TTL caching, fallback data, and structured result parsing
- **AR Navigation Engine**: Dead reckoning algorithm with step-length estimation, waypoint detection, adaptive speech cues, and visual AR guidance overlay
- **Intent Understanding**: Airport domain classifier and Function Calling schema design
- **Speech Management**: TTS queue system to prevent overlapping voice announcements
- **Conversation Memory**: Multi-turn context management for coherent user interactions
- **Test Suite**: 14-node test suite validating core flight search logic, caching, and error handling
- **Server Infrastructure**: Express proxy server with modular provider architecture

## Third-Party Services & Components

| Service/Component | Purpose | Notes |
|------------------|---------|-------|
| vivo AI Open Platform | LLM, ASR, TTS | Requires API credentials |
| Ctrip (携程) | Flight data source | Scraped via Playwright |
| Qunar (去哪儿) | Flight data source | Scraped via Playwright |
| Playwright | Browser automation | MIT License |
| Express | HTTP server framework | MIT License |
| QuickApp Framework | App runtime | Platform SDK |

## Known Limitations

- **Flight Search**: Relies on web scraping, which may break if Ctrip/Qunar update their page structure. A TTL cache (5 min) reduces request frequency but does not guarantee real-time accuracy.
- **AR Navigation**: Uses dead reckoning (step counting) rather than true indoor positioning (BLE/WiFi). Accuracy depends on consistent step length and phone orientation.
- **Platform Dependency**: The ASR/TTS features require the vivo AI platform and are tightly coupled to QuickApp runtime APIs — not directly portable to standard web browsers.
- **Scope**: Currently supports domestic Chinese flights (economy, single-trip, adult) only. International flights and multi-city itineraries are not implemented.
- **Demo Mode**: The AR navigation uses hardcoded airport waypoints for demonstration. Real-world deployment would require airport-specific map data.

## License

[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

MIT License. See [LICENSE](LICENSE) for details.

## Links

- **GitHub**: [https://github.com/lakeart/flightlight-ai-assistant](https://github.com/lakeart/flightlight-ai-assistant)
- **Gitee**: [https://gitee.com/lakeart/flightlight-ai-assistant](https://gitee.com/lakeart/flightlight-ai-assistant)

---

**航途有光** — Making air travel accessible, one voice command at a time.
