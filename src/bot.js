require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

function validateEnv() {
  const required = ["TELEGRAM_BOT_TOKEN", "NVD_API_KEY", "GEMINI_API_KEY"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(`Missing required environment variables: ${missing.join(", ")}`);
    process.exit(1);
  }
}

validateEnv();

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Rejection:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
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

require("./commands/start")(bot);
require("./commands/today")(bot);
require("./commands/explain")(bot);
require("./commands/subscribe")(bot);
require("./commands/critical")(bot);
require("./commands/help")(bot);
// require("./commands/quiz")(bot);

const schedulerTask = startDailyScheduler(bot);

bot.on("polling_error", (error) => {
  console.error("Telegram polling error:", error.message);
});

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  try {
    if (schedulerTask && typeof schedulerTask.stop === "function") {
      schedulerTask.stop();
    }
    await bot.stopPolling();
  } catch (err) {
    console.error("Error during shutdown:", err.message);
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

console.log("Bot is running");




