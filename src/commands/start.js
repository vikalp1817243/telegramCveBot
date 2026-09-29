module.exports = (bot) => {
	bot.onText(/\/start/, (msg) => {
		bot.sendMessage(msg.chat.id, "Welcome! I am your CVE Bot.");
	});
};
