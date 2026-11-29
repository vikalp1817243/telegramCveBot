const { addWatcher, removeWatcher } = require("../services/storage");

module.exports = (bot) => {
  bot.onText(/^\/watch$/i, async (msg) => {
    const chatId = msg.chat.id;
    const added = addWatcher(chatId);
    if (added) {
      await bot.sendMessage(
        chatId,
        "Live CVE watcher enabled! You'll receive new unique CVEs from cve.now every 30 minutes."
      );
    } else {
      await bot.sendMessage(
        chatId,
        "Live CVE watcher is already active for this chat."
      );
    }
  });

  bot.onText(/^\/unwatch$/i, async (msg) => {
    const chatId = msg.chat.id;
    const removed = removeWatcher(chatId);
    if (removed) {
      await bot.sendMessage(
        chatId,
        "Live CVE watcher paused. Send /watch anytime to re-enable."
      );
    } else {
      await bot.sendMessage(chatId, "Live CVE watcher is not currently active.");
    }
  });
};
