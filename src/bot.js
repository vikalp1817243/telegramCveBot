require("dotenv").config({ path: require("path").join(__dirname, ".env") });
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
// require("./commands/quiz")(bot);

startDailyScheduler(bot);

bot.on("polling_error", (error) => {
  console.error("Telegram polling error:", error.message);
});

console.log("Bot is running");




