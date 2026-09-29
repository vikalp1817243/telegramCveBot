
const { getlatestCVEs } = require("../services/nvd");
const { escapeHTML, getSeverityIcon } = require("../utils/format");

module.exports=(bot)=>{
    bot.onText(/\/today/, async (msg) => {
    const chatId = msg.chat.id;
    try {
        await bot.sendChatAction(chatId, "typing");
        const cves = await getlatestCVEs();
        for (const cve of cves) {
            const severity = cve.severity ?? "Not available";
            const score = cve.score ?? "Not yet scored";

            const icon = getSeverityIcon(severity);

            const text = `
                <b>${icon} ${escapeHTML(cve.id)}</b>

                <b>Severity:</b> ${escapeHTML(String(severity))}
                <b>CVSS:</b> ${escapeHTML(String(score))}

                ${escapeHTML(cve.description.substring(0, 200))}...
            `;
            await bot.sendMessage(chatId, text, {
                parse_mode:"HTML",
                reply_markup:{
                    inline_keyboard:[
                        [
                            {
                                text: "📖 Explain",
                                callback_data: `explain:${cve.id}`
                            },
                            // {
                            //     text: "🛡 Mitigation",
                            //     callback_data: `mitigation:${cve.id}`
                            // }
                        ],
                        [
                            {
                                text: "🔗 NVD",
                                url: `https://nvd.nist.gov/vuln/detail/${cve.id}`
                            }
                        ]
                    ]
                }
            });
        }
    } catch (err) {
        console.error("CVE request error:", err.message);
        await bot.sendMessage(chatId, "Couldn't fetch CVEs right now.");
    }
    });
};