const { getRecentCVEs } = require("../services/nvd");
const { generateExplanation } = require("../services/gemini");
const { getRecentArchivedCVEs } = require("../services/storage");
const { sendLongMessage } = require("../services/telegram");
const logger = require("../utils/logger");

module.exports = (bot) => {
  bot.onText(/^\/trends$/i, async (msg) => {
    const chatId = msg.chat.id;
    try {
      await bot.sendChatAction(chatId, "typing");

      let weekCves = [];
      try {
        weekCves = await getRecentCVEs(168, 20);
      } catch (err) {
        logger.warn({ err }, "/trends NVD fetch failed, using local archive fallback");
      }

      const archived = getRecentArchivedCVEs(20);
      const byId = new Map();
      for (const c of [...archived, ...weekCves]) {
        if (c?.id) {
          byId.set(c.id, {
            id: c.id,
            severity: c.severity ?? "N/A",
            score: c.score ?? "N/A",
            description: c.description || c.title || "No description",
          });
        }
      }

      const combined = Array.from(byId.values()).slice(-25);
      if (combined.length === 0) {
        await bot.sendMessage(
          chatId,
          "Not enough recent CVE data available yet to generate a trend report."
        );
        return;
      }

      const prompt = `
        You are a threat intelligence analyst. Analyze this week's CVE data:

        ${combined.map((c) => `${c.id} | ${c.severity} | ${c.score} | ${c.description}`).join("\n")}

        Provide a weekly security report:
        1. <b>📈 This Week's Numbers</b> — Total CVEs analyzed, severity breakdown
        2. <b>🔥 Top 3 Most Critical</b> — Brief description of each
        3. <b>🏭 Most Affected Vendors</b> — Which vendors appeared most (or note if not specified)
        4. <b>🔍 Vulnerability Trends</b> — Common vuln types (XSS, RCE, overflow, etc.)
        5. <b>📚 Learning Focus</b> — What vuln type to study this week

        Return Telegram-compatible HTML using only <b>, <i>, <code>, <pre> tags.
        Keep it under 2000 characters.
      `;

      const report = await generateExplanation(prompt);
      await sendLongMessage(bot, chatId, report, { parse_mode: "HTML" });
    } catch (err) {
      logger.error({ err, chatId }, "/trends command failed");
      await bot.sendMessage(
        chatId,
        "Couldn't generate the weekly trend report right now. Please try again later."
      );
    }
  });
};
