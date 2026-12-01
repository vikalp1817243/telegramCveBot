const { addWatcher, removeWatcher } = require("../services/storage");
const { registerToggleCommands } = require("../utils/commands");

module.exports = (bot) => {
  registerToggleCommands(bot, {
    enableCommand: "watch",
    disableCommand: "unwatch",
    addFn: addWatcher,
    removeFn: removeWatcher,
    addedMsg: "Live CVE watcher enabled! You'll receive new unique CVEs from cve.now every 30 minutes.",
    alreadyActiveMsg: "Live CVE watcher is already active for this chat.",
    removedMsg: "Live CVE watcher paused. Send /watch anytime to re-enable.",
    notActiveMsg: "Live CVE watcher is not currently active.",
  });
};
