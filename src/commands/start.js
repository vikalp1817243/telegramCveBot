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
				"/subscribe - Enable daily 7:00 AM IST reminders",
				"/unsubscribe - Stop daily reminders",
				"/help - To check out more the commands"
			].join("\n")
		);
	});
};
