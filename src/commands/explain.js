
const { generateExplanation } = require("../services/gemini");
const { getCVEById } = require("../services/nvd");
const { getCveNowDetails } = require("../services/cvenow");
const { sendLongMessage } = require("../services/telegram");
const { escapeHTML } = require("../utils/format");
const logger = require("../utils/logger");

async function fetchCVEWithFallback(cveId) {
    const nvdCve = await getCVEById(cveId);
    if (nvdCve) return nvdCve;

    const cveNow = await getCveNowDetails(cveId);
    if (!cveNow) return null;

    return {
        id: cveNow.id,
        score: cveNow.score ?? "N/A",
        severity: cveNow.severity ?? "N/A",
        description: cveNow.description || cveNow.title || "No description",
    };
}

module.exports = (bot) => {
    const explainCVE = async (chatId, cveId) => {
        try {
            await bot.sendChatAction(chatId, "typing");
            const cve = await fetchCVEWithFallback(cveId);
            if (!cve) {
                await bot.sendMessage(chatId, `Could not find information for ${cveId}.`);
                return;
            }
            const prompt = `
                You are a cybersecurity educator explaining vulnerabilities to a junior cybersecurity student.

                Explain the following CVE clearly, concisely, and technically accurately.

                IMPORTANT RULES:

                1. Treat the NVD description provided below as the primary source of truth.
                2. Do not invent affected parameters, endpoints, filenames, functions, versions, attack vectors, exploit details, or remediation steps.
                3. If a detail is not present in the supplied CVE information, say:
                "Not specified in the CVE data."
                4. You may provide general cybersecurity background when useful, but clearly distinguish it from facts specific to this CVE.
                5. Do not provide a working exploit, weaponized payload, or instructions for attacking a real target.
                6. Do not claim that a vulnerability exists in a specific component unless that information is supported by the supplied CVE data.
                7. Keep the explanation suitable for someone learning web application security and vulnerability analysis.

                CVE ID:
                ${cve.id ?? "Not specified in the CVE data."}

                NVD DESCRIPTION:
                ${cve.description ?? "Not specified in the CVE data."}

                CVSS SCORE:
                ${cve.score ?? "Not yet scored."}
                Explain the CVE using exactly these sections by using only the supplied CVE data. Do not invent missing information.:

                1. What is the vulnerability?
                Briefly identify the vulnerability type and explain it in simple terms.

                2. How does it work?
                Explain the vulnerability mechanism using only information supported by the CVE description.
                If the exact technical mechanism is unknown, say so.

                3. What could an attacker achieve?
                Explain the potential impact described or implied by the CVE.
                Do not exaggerate the impact.

                4. Who or what is affected?
                Identify the affected product, component, software, or versions if specified.
                If not specified, say so.

                5. How can defenders mitigate it?
                Prioritize the remediation or fixed version stated in the CVE information.
                Do not invent a patch or fixed version.
                You may mention general defensive practices separately when appropriate.

                6. Key takeaway for a junior pentester
                Give one or two practical lessons about what to look for when assessing similar vulnerabilities.
                Do not provide a working exploit.

                FORMATTING:

                Return the response as Telegram-compatible HTML.

                Use only these HTML tags:
                <b>
                <i>
                <code>
                <pre>

                Do not use Markdown formatting.

                Do not use Markdown headings.
                Do not use asterisks for bold text.
                Do not use triple backticks.
                Do not use HTML tags such as h1, h2, h3, ul, li, table, or div.

                Use blank lines between sections.

                Keep the response concise enough to read comfortably in Telegram.
            `;
            const explanation = await generateExplanation(prompt);
            await sendLongMessage(
                bot,
                chatId,
                `<b>📖 ${escapeHTML(cve.id)} — Explanation</b>\n\n${explanation}`,
                { parse_mode: "HTML" }
            );
        } catch (error) {
            logger.error({ err: error, chatId, cveId }, "Explanation error");
            await bot.sendMessage(
                chatId,
                "I couldn't generate the explanation right now. Please try again in a moment."
            );
        }
    };
    const generateMitigation = async (chatId, cveId) => {
        try {
            await bot.sendChatAction(chatId, "typing");
            const cve = await fetchCVEWithFallback(cveId);
            if (!cve) {
                await bot.sendMessage(chatId, `Could not find information for ${cveId}.`);
                return;
            }
            const prompt = `
                You are a cybersecurity educator explaining vulnerabilities to a junior cybersecurity student.

                Provide mitigation guidance for the following CVE.

                IMPORTANT RULES:

                1. Treat the NVD description provided below as the primary source of truth.
                2. Do not invent affected parameters, endpoints, filenames, functions, versions, attack vectors, exploit details, or remediation steps.
                3. If a detail is not present in the supplied CVE information, say:
                "Not specified in the CVE data."
                4. You may provide general cybersecurity background when useful, but clearly distinguish it from facts specific to this CVE.
                5. Do not provide a working exploit, weaponized payload, or instructions for attacking a real target.
                6. Do not claim that a vulnerability exists in a specific component unless that information is supported by the supplied CVE data.
                7. Keep the explanation suitable for someone learning web application security and vulnerability analysis.

                CVE ID:
                ${cve.id ?? "Not specified in the CVE data."}

                NVD DESCRIPTION:
                ${cve.description ?? "Not specified in the CVE data."}

                CVSS SCORE:
                ${cve.score ?? "Not yet scored."}
                Use only the supplied CVE data. Do not invent missing information.


                Provide mitigation guidance using exactly these sections:

                1. How can defenders mitigate it?
                Prioritize the remediation or fixed version stated in the CVE information.
                Do not invent a patch or fixed version.
                You may mention general defensive practices separately when appropriate.

                2. Key takeaway for a junior pentester
                Give one or two practical lessons about what to look for when assessing similar vulnerabilities.
                Do not provide a working exploit.

                FORMATTING:

                Return the response as Telegram-compatible HTML.

                Use only these HTML tags:
                <b>
                <i>
                <code>
                <pre>

                Do not use Markdown formatting.

                Do not use Markdown headings.
                Do  not use asterisks for bold text.
                Do not use triple backticks.
                Do not use HTML tags such as h1, h2, h3, ul, li, table, or div.

                Use blank lines between sections.

                Keep the response concise enough to read comfortably in Telegram.
            `;
            const mitigation = await generateExplanation(prompt);
            await sendLongMessage(
                bot,
                chatId,
                `<b>🛡 ${escapeHTML(cve.id)} — Mitigation</b>\n\n${mitigation}`,
                { parse_mode: "HTML" }
            );
        } catch (error) {
            logger.error({ err: error, chatId, cveId }, "Mitigation error");
            await bot.sendMessage(
                chatId,
                "I couldn't generate the mitigation guidance right now. Please try again in a moment."
            );
        }
    };
    bot.on("callback_query", async (query) => {
        if (!query.data || !query.message) {
            return;
        }
        const chatId = query.message.chat.id;
        const data = query.data;
        const [action, cveId] = data.split(":");

        await bot.answerCallbackQuery(query.id, {
            text: action === "explain"
            ? "Generating explanation..."
            : action === "mitigation"
            ? "Generating mitigation..."
            : "Processing..."
        });
        if (action === "explain") {
            await explainCVE(chatId, cveId);
        }
        else if (action === "mitigation") {
            await generateMitigation(chatId, cveId);
        }
    });

    bot.onText(/^\/explain(?:\s+(.+))?$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        const rawInput = match[1]?.trim();
        if (!rawInput) {
            await bot.sendMessage(chatId, "Usage: /explain CVE-YYYY-NNNN");
            return;
        }
        const cveId = rawInput.toUpperCase();
        if (!/^CVE-\d{4}-\d{4,}$/.test(cveId)) {
            await bot.sendMessage(
                chatId,
                "Invalid CVE format. Please use: /explain CVE-YYYY-NNNN (e.g. /explain CVE-2024-1234)"
            );
            return;
        }
        await explainCVE(chatId, cveId);
    });
};