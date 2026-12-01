const { addSubscriber } = require("../services/storage");

module.exports = (bot) => {
	bot.onText(/^\/start$/i, async (msg) => {
		const chatId = msg.chat.id;
		addSubscriber(chatId);
		await bot.sendMessage(
			chatId,
			[
				"Welcome! I am your CVE Bot.",
				"",
				"You're subscribed to daily CVE updates at 7:00 AM IST.",
				"",
				"Commands:",
				"/today - Fetch CVEs published today",
				"/critical - Fetch recent critical CVEs",
				"/explain CVE-YYYY-NNNN - Explain a specific CVE",
				"/quiz CVE-YYYY-NNNN - Take a quiz on a CVE",
				"/ask <question> - Ask anything about recent CVEs",
				"/search <keyword> - Search CVEs with AI summary",
				"/trends - Weekly AI threat trend report",
				"/subscribe - Enable daily 7:00 AM IST AI briefing",
				"/unsubscribe - Stop daily reminders",
				"/watch - Enable 30-min live CVE alerts (cve.now)",
				"/unwatch - Pause live CVE alerts",
				"/backup - Create a data backup (cloud/local)",
				"/export - Download local CVE archive",
				"/stats - View storage statistics",
				"/help - To check out more the commands"
			].join("\n")
		);
	});
};
