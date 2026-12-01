const dayjs = require("dayjs");
const { escapeHTML, getSeverityIcon, formatCVSSVector } = require("../utils/format");

/**
 * Sends a formatted CVE summary card with Explain, Mitigation, and NVD buttons.
 */
async function sendCVECard(bot, chatId, cve) {
  const severity = cve.severity ?? "Not available";
  const score = cve.score ?? "Not yet scored";
  const icon = getSeverityIcon(severity);

  const description =
    cve.description.length > 200
      ? `${cve.description.substring(0, 200)}...`
      : cve.description;

  const severityLabel = cve.aiEstimate
    ? `${escapeHTML(String(severity))} (🤖 AI estimate: <b>${escapeHTML(cve.aiEstimate.estimated_severity)}</b> — ${escapeHTML(cve.aiEstimate.reasoning)})`
    : escapeHTML(String(severity));

  const text = [
    `<b>${icon} ${escapeHTML(cve.id)}</b>`,
    "",
    `<b>Severity:</b> ${severityLabel}`,
    `<b>CVSS:</b> ${escapeHTML(String(score))}`,
    "",
    escapeHTML(description),
  ].join("\n");

  await bot.sendMessage(chatId, text, {
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: "📖 Explain",
            callback_data: `explain:${cve.id}`,
          },
          {
            text: "🛡 Mitigation",
            callback_data: `mitigation:${cve.id}`,
          },
        ],
        [
          {
            text: "🔗 NVD",
            url: `https://nvd.nist.gov/vuln/detail/${cve.id}`,
          },
        ],
      ],
    },
  });
}

/**
 * Sends a detailed live-watcher CVE card using cve.now data (no AI call).
 */
async function sendWatcherCVECard(bot, chatId, cve) {
  const severity = cve.severity ?? "N/A";
  const score = cve.score ?? "N/A";
  const icon = getSeverityIcon(severity);

  const primaryCvss = Array.isArray(cve.cvss) && cve.cvss[0] ? cve.cvss[0] : null;
  const vectorBlock = primaryCvss?.vector
    ? `<b>Vector (${escapeHTML(primaryCvss.version || "CVSS")}):</b>\n<pre>${formatCVSSVector(primaryCvss.vector)}</pre>`
    : null;

  let affectedText = "Not specified";
  if (Array.isArray(cve.affected) && cve.affected.length > 0) {
    affectedText = cve.affected
      .slice(0, 3)
      .map((a) => {
        const name = [a.vendor, a.product].filter(Boolean).join(" / ");
        const vers = Array.isArray(a.versions)
          ? a.versions.map((v) => v.version).filter(Boolean).slice(0, 3).join(", ")
          : "";
        return vers ? `${name} (${vers})` : name;
      })
      .filter(Boolean)
      .join("; ");
  } else if (cve.vendor || cve.product) {
    affectedText = [cve.vendor, cve.product].filter(Boolean).join(" / ");
  }

  const weaknesses = Array.isArray(cve.weaknesses) && cve.weaknesses.length > 0
    ? cve.weaknesses
        .slice(0, 3)
        .map((w) => (w.description ? `${w.id} (${w.description})` : w.id))
        .join(", ")
    : null;

  const signals = [
    `KEV: ${cve.kev ? "🚨 Yes" : "No"}`,
    `Exploit: ${cve.exploit ? "⚠️ Public" : "No"}`,
  ];
  if (cve.epss !== null && cve.epss !== undefined) {
    signals.push(`EPSS: ${(Number(cve.epss) * 100).toFixed(2)}%`);
  }

  const published = cve.published
    ? dayjs(cve.published).format("YYYY-MM-DD HH:mm [UTC]")
    : "N/A";

  const rawDesc = cve.description || cve.title || "No description available.";
  const headerLines = [
    `<b>${icon} ${escapeHTML(cve.id)}</b>`,
    cve.title && cve.title !== rawDesc ? `<i>${escapeHTML(cve.title)}</i>` : null,
    "",
    `<b>Severity:</b> ${escapeHTML(String(severity))} | <b>CVSS:</b> ${escapeHTML(String(score))}`,
    vectorBlock,
    `<b>Affected:</b> ${escapeHTML(affectedText)}`,
    weaknesses ? `<b>Weakness:</b> ${escapeHTML(weaknesses)}` : null,
    `<b>Signals:</b> ${escapeHTML(signals.join(" | "))}`,
    `<b>Published:</b> ${escapeHTML(published)}`,
    "",
  ].filter((line) => line !== null);

  const header = headerLines.join("\n");
  const maxDescLen = Math.max(200, 3900 - header.length);
  const description =
    rawDesc.length > maxDescLen
      ? `${rawDesc.substring(0, maxDescLen)}...`
      : rawDesc;

  const text = `${header}\n${escapeHTML(description)}`;

  await bot.sendMessage(chatId, text, {
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: "📖 Explain",
            callback_data: `explain:${cve.id}`,
          },
          {
            text: "🛡 Mitigation",
            callback_data: `mitigation:${cve.id}`,
          },
        ],
      ],
    },
  });
}

/**
 * Sends a message, splitting on paragraph/line boundaries if it exceeds Telegram's 4096-char limit.
 */
async function sendLongMessage(bot, chatId, text, opts = {}) {
  const MAX = 4096;
  const chunks = [];

  if (text.length <= MAX) {
    chunks.push(text);
  } else {
    let remaining = text;
    while (remaining.length > MAX) {
      let splitAt = remaining.lastIndexOf("\n\n", MAX);
      if (splitAt < 1) splitAt = remaining.lastIndexOf("\n", MAX);
      if (splitAt < 1) splitAt = MAX;
      chunks.push(remaining.slice(0, splitAt));
      remaining = remaining.slice(splitAt).trimStart();
    }
    if (remaining) chunks.push(remaining);
  }

  for (const chunk of chunks) {
    try {
      await bot.sendMessage(chatId, chunk, opts);
    } catch (err) {
      if (opts.parse_mode && err.response?.statusCode === 400) {
        const { parse_mode, ...plainOpts } = opts;
        await bot.sendMessage(chatId, chunk, plainOpts);
      } else {
        throw err;
      }
    }
  }
}

module.exports = { sendCVECard, sendWatcherCVECard, sendLongMessage };
