const { escapeHTML, getSeverityIcon } = require("../utils/format");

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

  const text = [
    `<b>${icon} ${escapeHTML(cve.id)}</b>`,
    "",
    `<b>Severity:</b> ${escapeHTML(String(severity))}`,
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

module.exports = { sendCVECard };
