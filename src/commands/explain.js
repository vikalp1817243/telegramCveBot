const { buildEducatorPrompt, generateExplanation } = require("../services/gemini");
const { getCVEByIdWithFallback } = require("../services/cveLookup");
const { sendLongMessage } = require("../services/telegram");
const { archiveCVEs, archiveExplanation } = require("../services/storage");
const { escapeHTML, parseCveId, sanitizeTelegramHTML } = require("../utils/format");
const { safeReply, safeAnswerCallbackQuery } = require("../utils/commands");
const logger = require("../utils/logger");

const EXPLAIN_SECTIONS = `
Explain the CVE using exactly these sections by using only the supplied CVE data. Do not invent missing information:

1. What is the vulnerability?
Briefly identify the vulnerability type and explain it in simple terms.

2. How does it work?
Explain the vulnerability mechanism using only information supported by the CVE description.
If the exact technical mechanism is unknown, say so.

3. What could an attacker achieve?
Explain the potential impact described or implied by the CVE.
Do not exaggerate the impact.

4. Who or what is affected?
Identify the affected product, component, software, or versions if specified.
If not specified, say so.

5. How can defenders mitigate it?
Prioritize the remediation or fixed version stated in the CVE information.
Do not invent a patch or fixed version.
You may mention general defensive practices separately when appropriate.

6. Red & Blue Team takeaway
Give one practical Red Team lesson (what to look for when assessing similar vulnerabilities, without providing a working exploit) and one Blue Team lesson (what to detect, monitor, or harden).
`.trim();

const MITIGATION_SECTIONS = `
Use only the supplied CVE data. Do not invent missing information.

Provide mitigation guidance using exactly these sections:

1. How can defenders mitigate it?
Prioritize the remediation or fixed version stated in the CVE information.
Do not invent a patch or fixed version.
You may mention general defensive practices separately when appropriate.

2. Red & Blue Team takeaway
Give one practical Red Team lesson (what to look for when assessing similar vulnerabilities, without providing a working exploit) and one Blue Team lesson (what to detect, monitor, or harden).
`.trim();

module.exports = (bot) => {
  const explainCVE = async (chatId, cveId) => {
    try {
      await bot.sendChatAction(chatId, "typing");
      const cve = await getCVEByIdWithFallback(cveId);
      if (!cve) {
        await bot.sendMessage(chatId, `Could not find information for ${cveId}.`);
        return;
      }

      const prompt = buildEducatorPrompt({
        cve,
        task: "Explain the following CVE clearly, concisely, and technically accurately.",
        sections: EXPLAIN_SECTIONS,
      });

      const rawExplanation = await generateExplanation(prompt);
      const explanation = sanitizeTelegramHTML(rawExplanation);
      archiveCVEs([cve]);
      archiveExplanation(cve.id, "explain", explanation);

      await sendLongMessage(
        bot,
        chatId,
        `<b>📖 ${escapeHTML(cve.id)} — Explanation</b>\n\n${explanation}`,
        { parse_mode: "HTML" }
      );

      await bot.sendMessage(
        chatId,
        `Ready to test your understanding of <b>${escapeHTML(cve.id)}</b>?`,
        {
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: `🎯 Take Quiz (${cve.id})`,
                  callback_data: `quiz:${cve.id}`,
                },
              ],
            ],
          },
        }
      );
    } catch (error) {
      logger.error({ err: error, chatId, cveId }, "Explanation error");
      await safeReply(
        bot,
        chatId,
        "I couldn't generate the explanation right now. Please try again in a moment."
      );
    }
  };

  const generateMitigation = async (chatId, cveId) => {
    try {
      await bot.sendChatAction(chatId, "typing");
      const cve = await getCVEByIdWithFallback(cveId);
      if (!cve) {
        await bot.sendMessage(chatId, `Could not find information for ${cveId}.`);
        return;
      }

      const prompt = buildEducatorPrompt({
        cve,
        task: "Provide mitigation guidance for the following CVE.",
        sections: MITIGATION_SECTIONS,
      });

      const rawMitigation = await generateExplanation(prompt);
      const mitigation = sanitizeTelegramHTML(rawMitigation);
      archiveCVEs([cve]);
      archiveExplanation(cve.id, "mitigation", mitigation);

      await sendLongMessage(
        bot,
        chatId,
        `<b>🛡 ${escapeHTML(cve.id)} — Mitigation</b>\n\n${mitigation}`,
        { parse_mode: "HTML" }
      );
    } catch (error) {
      logger.error({ err: error, chatId, cveId }, "Mitigation error");
      await safeReply(
        bot,
        chatId,
        "I couldn't generate the mitigation guidance right now. Please try again in a moment."
      );
    }
  };

  bot.on("callback_query", async (query) => {
    if (!query?.data || !query?.message?.chat?.id) return;

    const chatId = query.message.chat.id;
    const [action, rawCveId] = query.data.split(":");
    if (action !== "explain" && action !== "mitigation") return;

    await safeAnswerCallbackQuery(bot, query.id, {
      text: action === "explain" ? "Generating explanation..." : "Generating mitigation...",
    });

    const cveId = parseCveId(rawCveId);
    if (!cveId) {
      await safeReply(bot, chatId, "Invalid CVE ID.");
      return;
    }

    if (action === "explain") {
      await explainCVE(chatId, cveId);
    } else {
      await generateMitigation(chatId, cveId);
    }
  });

  bot.onText(/^\/explain(?:\s+(.+))?$/i, async (msg, match) => {
    const chatId = msg.chat?.id;
    if (!chatId) return;

    const rawInput = match[1]?.trim();
    if (!rawInput) {
      await safeReply(bot, chatId, "Usage: /explain CVE-YYYY-NNNN");
      return;
    }

    const cveId = parseCveId(rawInput);
    if (!cveId) {
      await safeReply(
        bot,
        chatId,
        "Invalid CVE format. Please use: /explain CVE-YYYY-NNNN (e.g. /explain CVE-2024-1234)"
      );
      return;
    }

    await explainCVE(chatId, cveId);
  });
};
