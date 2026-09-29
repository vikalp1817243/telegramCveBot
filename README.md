# CVE Bot

CVE Bot is a Telegram bot that retrieves recently published vulnerabilities from the NVD and uses Gemini to explain them for junior cybersecurity learners.

## Features

- Welcome message through `/start`
- Lists up to five CVEs published today through `/today`
- Shows CVE ID, severity, CVSS score, and a shortened description
- Provides inline buttons for:
  - CVE explanation
  - Mitigation guidance
  - NVD vulnerability details
- Supports direct explanations with `/explain <CVE-ID>`
- Uses Telegram-compatible HTML formatting for generated responses
- Falls back to a lighter Gemini model if the primary model request fails

## Requirements

- Node.js 18 or newer
- A Telegram bot token
- An NVD API key
- A Google Gemini API key

## Installation

Clone the repository and enter its directory:

```bash
git clone <repository-url> cveBOT
cd cveBOT
```

Install the dependencies:

```bash
npm install
```

Create `src/.env` with the following values:

```env
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
NVD_API_KEY=your_nvd_api_key
GEMINI_API_KEY=your_gemini_api_key
```

The `.env` file is ignored by Git. Do not commit API keys or bot tokens.

## Running the Bot

Start the bot normally:

```bash
npm start
```

Run it with automatic restart during development:

```bash
npx nodemon src/bot.js
```

When successful, the process prints `Bot is running` and begins polling Telegram for updates.

## Telegram Commands

| Command | Description |
| --- | --- |
| `/start` | Displays the welcome message |
| `/today` | Fetches CVEs published today from the NVD |
| `/explain CVE-YYYY-NNNN` | Generates an educational explanation for a CVE |

The `/today` results include inline buttons for explanation, mitigation, and the corresponding NVD page.

## Project Structure

```text
src/
  bot.js                  Application entry point and Telegram polling
  commands/
    start.js              /start command
    today.js              Current-day CVE retrieval and summaries
    explain.js            Explanation and mitigation handlers
    quiz.js               Optional quiz command, currently disabled
    critical.js           Optional critical-CVE command, currently disabled
  services/
    gemini.js             Gemini content generation
    nvd.js                NVD API requests and CVSS extraction
    telegram.js           Telegram-related service helpers
  utils/
    format.js             Telegram HTML escaping and severity icons
```

## Data Sources and AI Behavior

- CVE metadata comes from the NVD CVE API.
- Explanations and mitigation guidance are generated with Gemini using the NVD description as the primary source.
- The prompts instruct Gemini not to invent vulnerability details or provide working exploits.
- Generated messages are sent as Telegram HTML, using only supported formatting tags.

## Troubleshooting

### The bot does not start

Check that `src/.env` exists and contains `TELEGRAM_BOT_TOKEN`. Also make sure another bot process is not already polling with the same token.

### NVD requests fail

Check `NVD_API_KEY`, network access, and the NVD API rate limit. The `/today` command requests CVEs published between the start of the current day and the current time.

### Gemini requests fail

Check `GEMINI_API_KEY` and the model availability for your account. The Gemini service attempts a fallback model after a primary request fails.

### Telegram reports an HTML parsing error

Telegram supports only a limited set of HTML tags. Keep generated output limited to `<b>`, `<i>`, `<code>`, and `<pre>`, and escape user or API-provided text before inserting it into an HTML message.

## Safety

This project is intended for defensive security education and vulnerability analysis. It should not be used to develop or deliver exploits against systems without authorization.
