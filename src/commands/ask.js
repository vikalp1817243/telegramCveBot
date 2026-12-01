const { getRecentCVEs } = require("../services/nvd");
const { getCVEByIdWithFallback } = require("../services/cveLookup");
const { generateExplanation } = require("../services/gemini");
const { getRecentArchivedCVEs } = require("../services/storage");
const { sendLongMessage } = require("../services/telegram");
const logger = require("../utils/logger");

module.exports = (bot) => {
  bot.onText(/^\/ask(?:\s+(.+))?$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const question = match[1]?.trim();
    if (!question) {
      await bot.sendMessage(
        chatId,
        "Usage: /ask <your question>\nExample: /ask which of today's CVEs affect Linux?"
      );
      return;
    }

    try {
      await bot.sendChatAction(chatId, "typing");

      // If the question mentions specific CVE IDs, fetch their exact details too
      const mentionedIds = [...new Set(question.toUpperCase().match(/CVE-\d{4}-\d{4,}/g) || [])].slice(0, 3);
      const mentionedCves = (
        await Promise.all(mentionedIds.map((id) => getCVEByIdWithFallback(id).catch(() => null)))
      ).filter(Boolean);

      let todayCves = [];
      try {
        todayCves = await getRecentCVEs(24, 10);
      } catch (err) {
        logger.warn({ err }, "/ask NVD fetch failed, relying on archive");
      }

      const archivedCves = getRecentArchivedCVEs(15).map((c) => ({
        id: c.id,
        severity: c.severity,
        score: c.score,
        description: c.description || c.title,
      }));

      const prompt = `
        You are cveBOT, a cybersecurity assistant on Telegram.
        Answer the user's question accurately using only the supplied CVE context and general defensive security knowledge.
        Do not invent CVE details or exploit payloads. If the context doesn't have enough data, say so clearly.

        User question: "${question}"

        Mentioned CVEs: ${JSON.stringify(mentionedCves)}
        Recent 24h NVD CVEs: ${JSON.stringify(todayCves)}
        Recently Archived CVEs: ${JSON.stringify(archivedCves)}

        Format as Telegram-compatible HTML using only <b>, <i>, <code>, <pre> tags.
      `;

      const answer = await generateExplanation(prompt);
      await sendLongMessage(bot, chatId, answer, { parse_mode: "HTML" });
    } catch (err) {
      logger.error({ err, chatId }, "/ask command failed");
      await bot.sendMessage(
        chatId,
        "I couldn't answer that right now. Please try again in a moment."
      );
    }
  });
};
