
const { getlatestCVEs } = require("../services/nvd");
const { estimateSeverity } = require("../services/gemini");
const { sendCVECard } = require("../services/telegram");
const logger = require("../utils/logger");

module.exports = (bot) => {
    bot.onText(/^\/today$/i, async (msg) => {
        const chatId = msg.chat.id;
        try {
            await bot.sendChatAction(chatId, "typing");
            const cves = await getlatestCVEs();
            if (!cves || cves.length === 0) {
                await bot.sendMessage(chatId, "No CVEs have been published today yet.");
                return;
            }
            const enriched = await Promise.all(
                cves.map(async (cve) => {
                    if (cve.score === "N/A") {
                        const aiEstimate = await estimateSeverity(cve);
                        return aiEstimate ? { ...cve, aiEstimate } : cve;
                    }
                    return cve;
                })
            );
            for (const cve of enriched) {
                await sendCVECard(bot, chatId, cve);
            }
        } catch (err) {
            logger.error({ err, chatId }, "CVE request error");
            await bot.sendMessage(chatId, "Couldn't fetch CVEs right now.");
        }
    });
};