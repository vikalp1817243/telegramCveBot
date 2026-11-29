module.exports = (bot) => {
  bot.onText(/^\/help$/i, async (msg) => {
    const chatId = msg.chat.id;
    await bot.sendMessage(
      chatId,
      [
        "<b>Available Commands:</b>",
        "",
        "/start - Welcome message & auto-subscribe",
        "/today - Fetch CVEs published today",
        "/critical - Fetch recent critical CVEs (last 7 days)",
        "/explain CVE-YYYY-NNNN - Explain a specific CVE",
        "/subscribe - Enable daily 7:00 AM IST reminders",
        "/unsubscribe - Stop daily reminders",
        "/help - Show this help message",
      ].join("\n"),
      { parse_mode: "HTML" }
    );
  });
};