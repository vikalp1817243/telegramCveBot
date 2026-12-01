const { getCriticalCVEs } = require("../services/nvd");
const { sendCVECard } = require("../services/telegram");
const { sendCardsSafely, safeReply } = require("../utils/commands");
const logger = require("../utils/logger");

module.exports = (bot) => {
  bot.onText(/^\/critical$/i, async (msg) => {
    const chatId = msg.chat?.id;
    if (!chatId) return;

    try {
      await bot.sendChatAction(chatId, "typing");
      const cves = await getCriticalCVEs(7, 5);
      if (cves.length === 0) {
        await bot.sendMessage(
          chatId,
          "No critical CVEs found in the last 7 days."
        );
        return;
      }
      await sendCardsSafely(bot, chatId, cves, sendCVECard, "/critical");
    } catch (err) {
      logger.error({ err, chatId }, "Critical CVE request error");
      await safeReply(bot, chatId, "Couldn't fetch critical CVEs right now.");
    }
  });
};
