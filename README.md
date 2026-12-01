# CVE Bot

CVE Bot is a personal, production-ready Telegram bot that monitors newly disclosed vulnerabilities from **NVD** and **cve.now**, archives them locally, and uses **Google Gemini** for educational explanations, threat briefings, natural-language Q&A, and interactive quizzes.

## Features

- **Dual CVE Sources**:
  - **NVD API** (`/today`, `/critical`, `/search`) with exponential-backoff retry and 5-minute in-memory caching
  - **cve.now API** (`/watch`) 30-minute live watcher with deduplication, full CVSS vector tables, CISA KEV, Exploit, and EPSS signals (no AI calls on watcher alerts)
- **AI-Powered Learning & Threat Intel**:
  - `/explain CVE-YYYY-NNNN` & inline **Explain** / **Mitigation** buttons (with NVD → `cve.now` fallback and automatic message splitting for >4,096 chars)
  - `/quiz CVE-YYYY-NNNN` (plus a **Take Quiz** button after every explanation) using native Telegram quiz polls
  - `/ask <question>` natural-language Q&A over recent and archived CVEs
  - `/trends` weekly AI threat trend report
  - `/search <keyword>` NVD search with AI relevance summary
  - **Daily 7:00 AM AI Morning Briefing** (`/subscribe`) summarizing the last 24h
  - AI severity estimation for unscored (`N/A`) NVD CVEs in `/today`
- **Hybrid Data Layer**:
  - Rolling 7-day deduplication store (`data/store.json`) auto-pruned daily
  - Persistent local knowledge archive (`data/archive.json`) for all fetched CVEs, explanations, and quizzes
  - `/backup`, `/export`, and `/stats` commands
- **Production-Ready**:
  - Fail-fast env validation, global error handlers, graceful `SIGINT`/`SIGTERM` shutdown
  - Structured JSON logging via `pino`
  - HTTP health check endpoint (`GET /health` on port `3000`)
  - PM2 (`ecosystem.config.js`) and Docker (`Dockerfile` + `docker-compose.yml`) support

## Requirements

- **Node.js 22+** (see `.nvmrc`)
- A Telegram bot token (`TELEGRAM_BOT_TOKEN`)
- An NVD API key (`NVD_API_KEY`)
- A Google Gemini API key (`GEMINI_API_KEY`)

## Installation

```bash
git clone <repository-url> cveBOT
cd cveBOT
npm install
```

Create `.env` in the project root:

```env
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
NVD_API_KEY=your_nvd_api_key
GEMINI_API_KEY=your_gemini_api_key

# Optional overrides
# GEMINI_MODEL=gemini-3.8-flash
# GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite
# DAILY_CRON=0 7 * * *
# WATCH_CRON=*/30 * * * *
# TIMEZONE=Asia/Kolkata
# HEALTH_PORT=3000
# LOG_LEVEL=info
```

The `.env` file and `data/` directory are ignored by Git. Do not commit API keys or bot tokens.

## Running the Bot

### Local / Development

```bash
npm start      # run normally
npm run dev    # auto-restart with nodemon
npm test       # run unit tests (node --test)
```

### Production with PM2

```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### Production with Docker

```bash
docker compose up -d --build
```

When running, the bot logs `"Bot is running"` via `pino` and serves health checks on `http://localhost:3000`.

## Telegram Commands

| Command | Description |
| --- | --- |
| `/start` | Welcome message, command list, and daily briefing opt-in |
| `/today` | Fetch CVEs published today from NVD (with AI severity estimate if unscored) |
| `/critical` | Fetch critical CVEs from NVD (last 7 days) |
| `/explain CVE-YYYY-NNNN` | Generate an educational explanation (with Explain/Mitigation/Quiz flow) |
| `/quiz CVE-YYYY-NNNN` | Generate a 3-question interactive Telegram quiz for a CVE |
| `/ask <question>` | Ask natural-language questions about recent or archived CVEs |
| `/search <keyword>` | Search NVD CVEs with an AI relevance summary |
| `/trends` | Generate a weekly AI threat trend report |
| `/watch` / `/unwatch` | Enable or pause 30-minute `cve.now` live CVE alerts |
| `/subscribe` / `/unsubscribe` | Enable or stop the 7:00 AM daily AI morning briefing |
| `/backup [cloud\|local]` | Create a timestamped JSON backup in `data/backups/` |
| `/export` | Download `data/archive.json` as a Telegram file |
| `/stats` | View archived CVEs, saved explanations, cloud IDs, and backup count |
| `/help` | List available commands |

## Project Structure

```text
Dockerfile                Container image definition (node:22-alpine)
docker-compose.yml        Docker Compose service with persistent ./data volume
ecosystem.config.js       PM2 process manager configuration
src/
  bot.js                  Entry point, env validation, health server, graceful shutdown
  commands/
    ask.js                /ask natural-language Q&A
    backup.js             /backup, /export, and /stats commands
    critical.js           /critical command
    explain.js            /explain and Explain/Mitigation button handlers
    help.js               /help command
    quiz.js               /quiz command and post-explanation quiz handler
    search.js             /search command
    start.js              /start command
    subscribe.js          /subscribe and /unsubscribe commands
    today.js              /today command
    trends.js             /trends weekly report
    watch.js              /watch and /unwatch commands
  services/
    cveLookup.js          NVD-first lookup with cve.now fallback
    cvenow.js             cve.now API client
    gemini.js             Gemini client with multi-model fallback and JSON parsing
    nvd.js                NVD API client with retry and 5-minute cache
    scheduler.js          Daily 7:00 AM AI morning briefing cron job
    storage.js            Hybrid store (7-day rolling cloud + local archive + backups)
    telegram.js           CVE cards, CVSS table cards, and 4096-char message splitter
    watcher.js            30-minute cve.now live watcher cron job
  utils/
    format.js             HTML escaping, severity icons, and CVSS vector table formatter
    logger.js             Shared Pino structured logger
tests/
  bot.test.js             Unit tests (node --test)
```

## Safety

This project is intended for defensive security education and vulnerability analysis. It should not be used to develop or deliver exploits against systems without authorization.
