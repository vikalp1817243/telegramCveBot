const dayjs = require("dayjs");
const logger = require("../utils/logger");
const {
  escapeHTML,
  truncate,
  getSeverityIcon,
  formatCVSSVector,
  splitTelegramHTML,
} = require("../utils/format");

const TELEGRAM_MAX_LEN = 4096;
const MAX_CALLBACK_DATA_BYTES = 64;

function buildCallbackButton(text, action, cveId) {
  if (!cveId) return null;
  const callbackData = `${action}:${cveId}`;
  if (Buffer.byteLength(callbackData, "utf8") > MAX_CALLBACK_DATA_BYTES) {
    return null;
  }
  return { text, callback_data: callbackData };
}

function fitEscapedBody(header, rawBody, maxLen = TELEGRAM_MAX_LEN) {
  const safeHeader = header.length > maxLen - 50 ? `${header.slice(0, maxLen - 50)}...` : header;
  let limit = Math.max(50, maxLen - safeHeader.length - 10);
  let candidate = `${safeHeader}\n${escapeHTML(truncate(rawBody, limit))}`;

  while (candidate.length > maxLen && limit > 20) {
    limit = Math.floor(limit * 0.75);
    candidate = `${safeHeader}\n${escapeHTML(truncate(rawBody, limit))}`;
  }

  return candidate.length <= maxLen ? candidate : safeHeader.slice(0, maxLen);
}

/**
 * Sends a formatted CVE summary card with Explain, Mitigation, and NVD buttons.
 */
async function sendCVECard(bot, chatId, cve) {
  const cveId = String(cve?.id || "Unknown");
  const severity = cve?.severity ?? "Not available";
  const score = cve?.score ?? "Not yet scored";
  const icon = getSeverityIcon(severity);
  const rawDescription = String(cve?.description || "No description");

  const hasValidEstimate =
    cve?.aiEstimate &&
    cve.aiEstimate.estimated_severity &&
    cve.aiEstimate.reasoning;

  const severityLabel = hasValidEstimate
    ? `${escapeHTML(severity)} (🤖 AI estimate: <b>${escapeHTML(cve.aiEstimate.estimated_severity)}</b> — ${escapeHTML(truncate(cve.aiEstimate.reasoning, 250))})`
    : escapeHTML(severity);

  const header = [
    `<b>${icon} ${escapeHTML(cveId)}</b>`,
    "",
    `<b>Severity:</b> ${severityLabel}`,
    `<b>CVSS:</b> ${escapeHTML(score)}`,
    "",
  ].join("\n");

  const text = fitEscapedBody(header, truncate(rawDescription, 200), TELEGRAM_MAX_LEN);

  const actionRow = [
    buildCallbackButton("📖 Explain", "explain", cveId),
    buildCallbackButton("🛡 Mitigation", "mitigation", cveId),
  ].filter(Boolean);

  const inlineKeyboard = [];
  if (actionRow.length > 0) inlineKeyboard.push(actionRow);
  if (cve?.id) {
    inlineKeyboard.push([
      {
        text: "🔗 NVD",
        url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cveId)}`,
      },
    ]);
  }

  await bot.sendMessage(chatId, text, {
    parse_mode: "HTML",
    reply_markup: inlineKeyboard.length > 0 ? { inline_keyboard: inlineKeyboard } : undefined,
  });
}

/**
 * Sends a detailed live-watcher CVE card using cve.now data (no AI call).
 */
async function sendWatcherCVECard(bot, chatId, cve) {
  const cveId = String(cve?.id || "Unknown");
  const severity = cve?.severity ?? "N/A";
  const score = cve?.score ?? "N/A";
  const icon = getSeverityIcon(severity);

  const primaryCvss = Array.isArray(cve?.cvss) && cve.cvss[0] ? cve.cvss[0] : null;
  const vectorBlock = primaryCvss?.vector
    ? `<b>Vector (${escapeHTML(primaryCvss.version || "CVSS")}):</b>\n<pre>${truncate(formatCVSSVector(primaryCvss.vector), 800)}</pre>`
    : null;

  let affectedText = "Not specified";
  if (Array.isArray(cve?.affected) && cve.affected.length > 0) {
    const formatted = cve.affected
      .slice(0, 3)
      .filter((a) => a && typeof a === "object")
      .map((a) => {
        const name = [a.vendor, a.product].filter(Boolean).join(" / ");
        if (!name) return "";
        const vers = Array.isArray(a.versions)
          ? a.versions
              .map((v) => v?.version)
              .filter(Boolean)
              .slice(0, 3)
              .join(", ")
          : "";
        return vers ? `${name} (${vers})` : name;
      })
      .filter(Boolean)
      .join("; ");
    if (formatted) affectedText = truncate(formatted, 400);
  } else if (cve?.vendor || cve?.product) {
    affectedText = truncate([cve.vendor, cve.product].filter(Boolean).join(" / "), 400);
  }

  const weaknessesList = Array.isArray(cve?.weaknesses)
    ? cve.weaknesses
        .filter((w) => w && w.id)
        .slice(0, 3)
        .map((w) => (w.description ? `${w.id} (${w.description})` : String(w.id)))
    : [];
  const weaknesses = weaknessesList.length > 0 ? truncate(weaknessesList.join(", "), 300) : null;

  const signals = [
    `KEV: ${cve?.kev ? "🚨 Yes" : "No"}`,
    `Exploit: ${cve?.exploit ? "⚠️ Public" : "No"}`,
  ];
  const epssNum = Number(cve?.epss);
  if (cve?.epss !== null && cve?.epss !== undefined && cve?.epss !== "" && Number.isFinite(epssNum)) {
    signals.push(`EPSS: ${(epssNum * 100).toFixed(2)}%`);
  }

  const published =
    cve?.published && dayjs(cve.published).isValid()
      ? dayjs(cve.published).format("YYYY-MM-DD HH:mm [UTC]")
      : "N/A";

  const rawDesc = String(cve?.description || cve?.title || "No description available.");
  const titleLine =
    cve?.title && cve.title !== rawDesc
      ? `<i>${escapeHTML(truncate(cve.title, 300))}</i>`
      : null;

  const headerLines = [
    `<b>${icon} ${escapeHTML(cveId)}</b>`,
    titleLine,
    "",
    `<b>Severity:</b> ${escapeHTML(severity)} | <b>CVSS:</b> ${escapeHTML(score)}`,
    vectorBlock,
    `<b>Affected:</b> ${escapeHTML(affectedText)}`,
    weaknesses ? `<b>Weakness:</b> ${escapeHTML(weaknesses)}` : null,
    `<b>Signals:</b> ${escapeHTML(signals.join(" | "))}`,
    `<b>Published:</b> ${escapeHTML(published)}`,
    "",
  ].filter((line) => line !== null);

  const header = headerLines.join("\n");
  const text = fitEscapedBody(header, rawDesc, TELEGRAM_MAX_LEN);

  const actionRow = [
    buildCallbackButton("📖 Explain", "explain", cveId),
    buildCallbackButton("🛡 Mitigation", "mitigation", cveId),
  ].filter(Boolean);

  await bot.sendMessage(chatId, text, {
    parse_mode: "HTML",
    reply_markup: actionRow.length > 0 ? { inline_keyboard: [actionRow] } : undefined,
  });
}

function splitPlainText(text, maxLen = TELEGRAM_MAX_LEN) {
  const input = String(text ?? "");
  if (input.length <= maxLen) return [input];
  const chunks = [];
  let remaining = input;
  while (remaining.length > maxLen) {
    let splitAt = remaining.lastIndexOf("\n\n", maxLen);
    if (splitAt < 1) splitAt = remaining.lastIndexOf("\n", maxLen);
    if (splitAt < 1) splitAt = maxLen;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).trimStart();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

/**
 * Sends a message, splitting safely on paragraph/line boundaries and preserving HTML tags.
 */
async function sendLongMessage(bot, chatId, text, opts = {}) {
  const safeText = String(text ?? "");
  if (!safeText) return;

  const chunks =
    opts.parse_mode === "HTML"
      ? splitTelegramHTML(safeText, TELEGRAM_MAX_LEN)
      : splitPlainText(safeText, TELEGRAM_MAX_LEN);

  for (const chunk of chunks) {
    if (!chunk) continue;
    try {
      await bot.sendMessage(chatId, chunk, opts);
    } catch (err) {
      if (opts.parse_mode && err.response?.statusCode === 400) {
        logger.warn({ err, chatId }, "Telegram rejected formatted chunk, retrying as plain text");
        const { parse_mode, ...plainOpts } = opts;
        await bot.sendMessage(chatId, chunk.slice(0, TELEGRAM_MAX_LEN), plainOpts);
      } else {
        throw err;
      }
    }
  }
}

function isPermanentChatError(err) {
  const status = err?.response?.statusCode;
  if (status === 403) return true;
  if (status === 400) {
    const desc = String(err?.response?.body?.description || err?.message || "");
    return /chat not found|user is deactivated|peer_id_invalid|group chat was upgraded/i.test(desc);
  }
  return false;
}

/**
 * Broadcasts to a list of chat IDs, removing chats only on permanent delivery failures.
 */
async function broadcastToChats(chatIds, sendFn, onPermanentError, logContext) {
  let deliveredCount = 0;
  for (const chatId of chatIds) {
    try {
      await sendFn(chatId);
      deliveredCount += 1;
    } catch (err) {
      logger.error({ err, chatId }, `${logContext} send error`);
      if (isPermanentChatError(err) && typeof onPermanentError === "function") {
        onPermanentError(chatId);
      }
    }
  }
  return deliveredCount;
}

module.exports = {
  sendCVECard,
  sendWatcherCVECard,
  sendLongMessage,
  isPermanentChatError,
  broadcastToChats,
};
