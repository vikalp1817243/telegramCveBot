require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const logger = require("./utils/logger");

function validateEnv() {
  const required = ["TELEGRAM_BOT_TOKEN", "NVD_API_KEY", "GEMINI_API_KEY"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    logger.error({missing}, `Missing required environment variables`);
    process.exit(1);
  }
}

validateEnv();

process.on("unhandledRejection", (reason) => {
  logger.error({err: reason}, "Unhandled Rejection");
});

process.on("uncaughtException", (err) => {
  logger.fatal({err}, "Uncaught Exception");
  process.exit(1);
});

const TelegramBot = require("node-telegram-bot-api");

const token = process.env.TELEGRAM_BOT_TOKEN;

const bot = new TelegramBot(token, {
  polling: true,
  request: {
    agentOptions: { family: 4 },
  },
});

const { startDailyScheduler } = require("./services/scheduler");
const { startLiveWatcher } = require("./services/watcher");

require("./commands/start")(bot);
require("./commands/today")(bot);
require("./commands/explain")(bot);
require("./commands/subscribe")(bot);
require("./commands/critical")(bot);
require("./commands/watch")(bot);
require("./commands/help")(bot);
// require("./commands/quiz")(bot);

const schedulerTask = startDailyScheduler(bot);
const watcherTask = startLiveWatcher(bot);

bot.on("polling_error", (error) => {
  logger.error({err: error}, "Telegram polling error:");
});

async function shutdown(signal) {
  logger.info({signal}, "Shutting down gracefully...");
  try {
    if (schedulerTask && typeof schedulerTask.stop === "function") {
      schedulerTask.stop();
    }
    if (watcherTask && typeof watcherTask.stop === "function") {
      watcherTask.stop();
    }
    await bot.stopPolling();
  } catch (err) {
    logger.error({err}, "Error during shutdown");
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

logger.info("Bot is running");




