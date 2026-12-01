const logger = require("../utils/logger");

module.exports = (bot) => {
  bot.onText(/^\/help$/i, async (msg) => {
    const chatId = msg.chat?.id;
    if (!chatId) return;

    try {
      await bot.sendMessage(
        chatId,
        [
          "<b>Available Commands:</b>",
          "",
          "<b>CVE Lookup &amp; AI</b>",
          "/today - Fetch CVEs published today (NVD)",
          "/critical - Fetch critical CVEs from the last 7 days",
          "/explain CVE-YYYY-NNNN - AI explanation &amp; mitigation",
          "/quiz CVE-YYYY-NNNN - Interactive 3-question CVE quiz",
          "/ask &lt;question&gt; - Natural-language CVE Q&amp;A",
          "/search &lt;keyword&gt; - Search NVD CVEs with AI summary",
          "/trends - Weekly AI threat trend report",
          "",
          "<b>Alerts &amp; Briefings</b>",
          "/watch - Enable 30-min live CVE alerts (cve.now)",
          "/unwatch - Pause live CVE alerts",
          "/subscribe - Enable daily 7:00 AM IST AI briefing",
          "/unsubscribe - Stop daily AI briefing",
          "",
          "<b>Data &amp; Backup</b>",
          "/backup [cloud|local] - Create a JSON backup",
          "/export - Download local CVE archive",
          "/stats - View storage &amp; archive stats",
          "/start - Welcome message &amp; command overview",
          "/help - Show this help message",
        ].join("\n"),
        { parse_mode: "HTML" }
      );
    } catch (err) {
      logger.error({ err, chatId }, "/help command failed");
    }
  });
};
