const fs = require("fs");
const path = require("path");
const dayjs = require("dayjs");
const logger = require("../utils/logger");
const {
  ARCHIVE_PATH,
  createBackup,
  getStorageStats,
} = require("../services/storage");

module.exports = (bot) => {
  bot.onText(/^\/backup(?:\s+(cloud|local))?$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const source = match[1]?.toLowerCase() || "all";

    try {
      const backupPath = createBackup(source);
      const stats = fs.statSync(backupPath);
      const sizeKB = (stats.size / 1024).toFixed(1);
      await bot.sendMessage(
        chatId,
        `✅ Backup created (${source})\n📁 ${path.basename(backupPath)}\n💾 ${sizeKB} KB`
      );
    } catch (err) {
      logger.error({ err, source }, "Backup command failed");
      await bot.sendMessage(chatId, `❌ Backup failed: ${err.message}`);
    }
  });

  bot.onText(/^\/export$/i, async (msg) => {
    const chatId = msg.chat.id;
    try {
      if (!fs.existsSync(ARCHIVE_PATH)) {
        await bot.sendMessage(chatId, "No archive data yet.");
        return;
      }
      await bot.sendDocument(chatId, ARCHIVE_PATH, {
        caption: `📦 CVE Archive — ${dayjs().format("YYYY-MM-DD")}`,
      });
    } catch (err) {
      logger.error({ err }, "Export command failed");
      await bot.sendMessage(chatId, "❌ Export failed. Please try again.");
    }
  });

  bot.onText(/^\/stats$/i, async (msg) => {
    const chatId = msg.chat.id;
    const s = getStorageStats();
    await bot.sendMessage(
      chatId,
      [
        "<b>📊 cveBOT Storage Stats</b>",
        "",
        `CVEs archived (local): <b>${s.archivedCves}</b>`,
        `Explanations saved (local): <b>${s.savedExplanations}</b>`,
        `Digest IDs (7d cloud): <b>${s.cloudSentIds}</b>`,
        `Watcher IDs (7d cloud): <b>${s.cloudWatcherIds}</b>`,
        `Backups on disk: <b>${s.backupCount}</b>`,
      ].join("\n"),
      { parse_mode: "HTML" }
    );
  });
};
