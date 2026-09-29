
const { generateExplanation } = require("../services/gemini");
const { getCVEById} = require("../services/nvd");

module.exports = (bot) => {
    const explainCVE = async (chatId, cveId) => {
        try {
            const cve = await getCVEById(cveId);
            await bot.sendChatAction(chatId, "typing");
            const prompt = `
                You are a cybersecurity educator.

                Explain the following CVE to a junior cybersecurity student.

                IMPORTANT:
                - Use the NVD description as the source of truth.
                - Do not invent affected parameters, endpoints, exploit details,
                versions, attack vectors, or remediation steps that are not
                supported by the supplied information.
                - If something is unknown, explicitly say "Not specified in the CVE data".
                - Clearly distinguish facts from general cybersecurity background.
                - Do not provide a working exploit or weaponized payload.

                CVE ID:
                ${cve.id}

                NVD Description:
                ${cve.description}

                Structure the response as:

                1. What is the vulnerability?
                2. How does it work?
                3. What could an attacker achieve?
                4. Who/what is affected?
                5. How can defenders mitigate it?
                6. Key takeaway for a junior pentester

                Keep it concise and technically accurate.
            `;
            const explanation = await generateExplanation(prompt);
            await bot.sendMessage(chatId, explanation);
        } catch (error) {
            console.error("Explanation error:", error.message);
            await bot.sendMessage(
                chatId,
                "I couldn't generate the explanation right now. Please try again in a moment."
            );
        }
    };

    bot.on("callback_query", async (query) => {
        await bot.answerCallbackQuery(query.id, {
            text: "Generating explanation...",
        });
        const chatId = query.message.chat.id;
        const data = query.data;
        const [action, cveId] = data.split(":");
        if (action === "explain") {
            await explainCVE(chatId, cveId);
        }
    });

	bot.onText(/\/explain(.+)/, async (msg,match) => {
        const chatId=msg.chat.id;
        const cveId=match[1].trim();
        await explainCVE(chatId, cveId);
    });
};