const { getCriticalCVEs } = require("../services/nvd");
const { sendCVECard } = require("../services/telegram");
const logger = require("../utils/logger");

module.exports = (bot) => {
  bot.onText(/^\/critical$/i, async (msg) => {
    const chatId = msg.chat.id;
    try {
      await bot.sendChatAction(chatId, "typing");
      const cves = await getCriticalCVEs(7, 5);
      if (!cves || cves.length === 0) {
        await bot.sendMessage(
          chatId,
          "No critical CVEs found in the last 7 days."
        );
        return;
      }
      for (const cve of cves) {
        await sendCVECard(bot, chatId, cve);
      }
    } catch (err) {
      logger.error({ err, chatId }, "Critical CVE request error");
      await bot.sendMessage(
        chatId,
        "Couldn't fetch critical CVEs right now."
      );
    }
  });
};
