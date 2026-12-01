const { addSubscriber, removeSubscriber } = require("../services/storage");
const { registerToggleCommands } = require("../utils/commands");

module.exports = (bot) => {
  registerToggleCommands(bot, {
    enableCommand: "subscribe",
    disableCommand: "unsubscribe",
    addFn: addSubscriber,
    removeFn: removeSubscriber,
    addedMsg: "Subscribed! You will receive daily CVE updates at 7:00 AM IST.",
    alreadyActiveMsg: "You are already subscribed to daily CVE updates.",
    removedMsg: "Unsubscribed from daily CVE updates. Send /subscribe anytime to re-enable.",
    notActiveMsg: "You are not currently subscribed.",
  });
};
