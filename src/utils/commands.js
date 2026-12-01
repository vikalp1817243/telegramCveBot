const logger = require("./logger");

async function safeReply(bot, chatId, text, opts) {
  try {
    await bot.sendMessage(chatId, text, opts);
  } catch (err) {
    logger.warn({ err, chatId }, "Failed to send fallback reply");
  }
}

async function safeAnswerCallbackQuery(bot, queryId, opts) {
  try {
    await bot.answerCallbackQuery(queryId, opts);
  } catch (err) {
    logger.warn({ err, queryId }, "Failed to answer callback query");
  }
}

function getAdminChatIds() {
  return String(process.env.ADMIN_CHAT_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

function isAdminAuthorized(chatId) {
  const admins = getAdminChatIds();
  if (admins.length === 0) {
    return { allowed: false, configured: false };
  }
  return {
    allowed: admins.includes(String(chatId)),
    configured: true,
  };
}

async function sendCardsSafely(bot, chatId, cves, sendCardFn, logContext) {
  for (const cve of cves) {
    try {
      await sendCardFn(bot, chatId, cve);
    } catch (err) {
      logger.error({ err, chatId, cveId: cve?.id }, `${logContext} card send failed`);
    }
  }
}

function registerToggleCommands(
  bot,
  {
    enableCommand,
    disableCommand,
    addFn,
    removeFn,
    addedMsg,
    alreadyActiveMsg,
    removedMsg,
    notActiveMsg,
  }
) {
  const enableRe = new RegExp(`^\\/${enableCommand}$`, "i");
  const disableRe = new RegExp(`^\\/${disableCommand}$`, "i");

  bot.onText(enableRe, async (msg) => {
    const chatId = msg.chat?.id;
    if (!chatId) return;
    try {
      const added = addFn(chatId);
      await bot.sendMessage(chatId, added ? addedMsg : alreadyActiveMsg);
    } catch (err) {
      logger.error({ err, chatId }, `/${enableCommand} command failed`);
    }
  });

  bot.onText(disableRe, async (msg) => {
    const chatId = msg.chat?.id;
    if (!chatId) return;
    try {
      const removed = removeFn(chatId);
      await bot.sendMessage(chatId, removed ? removedMsg : notActiveMsg);
    } catch (err) {
      logger.error({ err, chatId }, `/${disableCommand} command failed`);
    }
  });
}

module.exports = {
  safeReply,
  safeAnswerCallbackQuery,
  isAdminAuthorized,
  sendCardsSafely,
  registerToggleCommands,
};
