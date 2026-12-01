const fs = require("fs");
const path = require("path");
const dayjs = require("dayjs");
const logger = require("../utils/logger");
const {
  ARCHIVE_PATH,
  createBackup,
  getStorageStats,
} = require("../services/storage");
const { isAdminAuthorized, safeReply } = require("../utils/commands");

const MAX_TELEGRAM_FILE_BYTES = 50 * 1024 * 1024;

async function ensureAdmin(bot, chatId) {
  const { allowed, configured } = isAdminAuthorized(chatId);
  if (allowed) return true;
  const msg = configured
    ? "⛔ This command is restricted to authorized administrators."
    : "⛔ Admin commands are disabled. Set ADMIN_CHAT_IDS in .env to enable them.";
  await safeReply(bot, chatId, msg);
  return false;
}

module.exports = (bot) => {
  bot.onText(/^\/backup(?:\s+(cloud|local))?$/i, async (msg, match) => {
    const chatId = msg.chat?.id;
    if (!chatId || !(await ensureAdmin(bot, chatId))) return;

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
      logger.error({ err, chatId, source }, "Backup command failed");
      await safeReply(bot, chatId, "❌ Backup failed. Please check server logs.");
    }
  });

  bot.onText(/^\/export$/i, async (msg) => {
    const chatId = msg.chat?.id;
    if (!chatId || !(await ensureAdmin(bot, chatId))) return;

    try {
      if (!fs.existsSync(ARCHIVE_PATH)) {
        await bot.sendMessage(chatId, "No archive data yet.");
        return;
      }
      const stats = fs.statSync(ARCHIVE_PATH);
      if (stats.size > MAX_TELEGRAM_FILE_BYTES) {
        await bot.sendMessage(
          chatId,
          "❌ Archive exceeds Telegram's 50 MB upload limit. Use /backup on the host instead."
        );
        return;
      }
      await bot.sendDocument(chatId, ARCHIVE_PATH, {
        caption: `📦 CVE Archive — ${dayjs().format("YYYY-MM-DD")}`,
      });
    } catch (err) {
      logger.error({ err, chatId }, "Export command failed");
      await safeReply(bot, chatId, "❌ Export failed. Please try again.");
    }
  });

  bot.onText(/^\/stats$/i, async (msg) => {
    const chatId = msg.chat?.id;
    if (!chatId || !(await ensureAdmin(bot, chatId))) return;

    try {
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
    } catch (err) {
      logger.error({ err, chatId }, "Stats command failed");
      await safeReply(bot, chatId, "❌ Could not load storage stats.");
    }
  });
};
