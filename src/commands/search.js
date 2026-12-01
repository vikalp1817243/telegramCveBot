const { searchCVEs } = require("../services/nvd");
const { generateExplanation } = require("../services/gemini");
const { sendCVECard, sendLongMessage } = require("../services/telegram");
const { archiveCVEs } = require("../services/storage");
const { escapeHTML } = require("../utils/format");
const logger = require("../utils/logger");

module.exports = (bot) => {
  bot.onText(/^\/search(?:\s+(.+))?$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const query = match[1]?.trim();
    if (!query) {
      await bot.sendMessage(
        chatId,
        "Usage: /search <keyword>\nExample: /search Apache"
      );
      return;
    }

    try {
      await bot.sendChatAction(chatId, "typing");
      const results = await searchCVEs(query, 10);

      if (!results || results.length === 0) {
        await bot.sendMessage(chatId, `No CVEs found for "${query}".`);
        return;
      }

      archiveCVEs(results);

      try {
        const prompt = `
          The user searched NVD for: "${query}"
          Here are ${results.length} CVE results. Briefly highlight the top 5 most relevant
          to the user's intent and why each matches.

          ${results.map((c) => `${c.id} (${c.severity}, CVSS ${c.score}): ${c.description}`).join("\n")}

          Format as Telegram-compatible HTML using only <b>, <i>, <code>, <pre> tags.
          Keep it concise (under 1500 characters).
        `;
        const summary = await generateExplanation(prompt);
        await sendLongMessage(
          bot,
          chatId,
          `<b>🔍 Search Summary: ${escapeHTML(query)}</b>\n\n${summary}`,
          { parse_mode: "HTML" }
        );
      } catch (aiErr) {
        logger.warn({ err: aiErr, query }, "/search AI summary failed, sending raw cards");
      }

      for (const cve of results.slice(0, 5)) {
        await sendCVECard(bot, chatId, cve);
      }
    } catch (err) {
      logger.error({ err, chatId, query }, "/search command failed");
      await bot.sendMessage(
        chatId,
        "Couldn't search CVEs right now. Please try again in a moment."
      );
    }
  });
};
