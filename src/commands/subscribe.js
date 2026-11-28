const { addSubscriber, removeSubscriber } = require("../services/storage");

module.exports = (bot) => {
  bot.onText(/^\/subscribe$/i, async (msg) => {
    const chatId = msg.chat.id;
    const added = addSubscriber(chatId);
    if (added) {
      await bot.sendMessage(
        chatId,
        "Subscribed! You will receive daily CVE updates at 7:00 AM IST."
      );
    } else {
      await bot.sendMessage(
        chatId,
        "You are already subscribed to daily CVE updates."
      );
    }
  });

  bot.onText(/^\/unsubscribe$/i, async (msg) => {
    const chatId = msg.chat.id;
    const removed = removeSubscriber(chatId);
    if (removed) {
      await bot.sendMessage(
        chatId,
        "Unsubscribed from daily CVE updates. Send /subscribe anytime to re-enable."
      );
    } else {
      await bot.sendMessage(chatId, "You are not currently subscribed.");
    }
  });
};
