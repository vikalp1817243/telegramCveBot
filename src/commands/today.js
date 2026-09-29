
const { getlatestCVEs } = require("../services/nvd");
const { escapeHTML } = require("../utils/format");

module.exports=(bot)=>{
    bot.onText(/\/today/, async (msg) => {
    const chatId = msg.chat.id;
    try {
        await bot.sendChatAction(chatId, "typing");
        const cves = await getlatestCVEs();
        for(const cve of cves){
            const text = `
                <b>${escapeHTML(cve.id)}</b>

                Severity: ${escapeHTML(String(cve.severity))}
                CVSS: ${escapeHTML(String(cve.score))}

                ${escapeHTML(cve.description.substring(0, 120))}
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