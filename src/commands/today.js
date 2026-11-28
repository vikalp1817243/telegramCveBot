
const { getlatestCVEs } = require("../services/nvd");
const { sendCVECard } = require("../services/telegram");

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
            for (const cve of cves) {
                await sendCVECard(bot, chatId, cve);
            }
        } catch (err) {
            console.error("CVE request error:", err.message);
            await bot.sendMessage(chatId, "Couldn't fetch CVEs right now.");
        }
    });
};