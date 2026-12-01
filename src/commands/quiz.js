const { generateExplanation, parseAIJson } = require("../services/gemini");
const { getCVEByIdWithFallback } = require("../services/cveLookup");
const { archiveCVEs, archiveQuiz } = require("../services/storage");
const { escapeHTML } = require("../utils/format");
const logger = require("../utils/logger");

const CVE_ID_REGEX = /^CVE-\d{4}-\d{4,}$/;

function truncate(str, max) {
  const s = String(str || "").trim();
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
}

module.exports = (bot) => {
  const sendQuizForCVE = async (chatId, cveId) => {
    try {
      await bot.sendChatAction(chatId, "typing");
      const cve = await getCVEByIdWithFallback(cveId);
      if (!cve) {
        await bot.sendMessage(
          chatId,
          `Could not find ${cveId} in NVD or cve.now, so a quiz cannot be generated.`
        );
        return;
      }

      if (!cve.description || cve.description === "No description") {
        await bot.sendMessage(
          chatId,
          `${cveId} does not have enough description data to generate a meaningful quiz.`
        );
        return;
      }

      const prompt = `
        Generate a 3-question multiple-choice quiz about this CVE for a junior cybersecurity student.
        Base questions strictly on the provided CVE details. Do not invent facts.

        CVE: ${cve.id}
        Severity: ${cve.severity} (CVSS: ${cve.score})
        Description: ${cve.description}

        Constraints:
        - Each question <= 250 characters
        - Exactly 4 options per question, each option <= 90 characters
        - "correct" is the 0-based index (0..3)
        - "explanation" <= 180 characters

        Return ONLY valid JSON (no markdown, no code fences):
        {
          "questions": [
            {
              "question": "...",
              "options": ["...", "...", "...", "..."],
              "correct": 0,
              "explanation": "..."
            }
          ]
        }
      `;

      const raw = await generateExplanation(prompt);
      let quiz;
      try {
        quiz = parseAIJson(raw);
      } catch (parseErr) {
        logger.warn({ err: parseErr, cveId }, "Failed to parse quiz JSON from Gemini");
        await bot.sendMessage(
          chatId,
          `Couldn't generate a valid quiz for ${cveId} right now. Please try again.`
        );
        return;
      }

      const validQuestions = (Array.isArray(quiz?.questions) ? quiz.questions : []).filter(
        (q) =>
          q?.question &&
          Array.isArray(q.options) &&
          q.options.length >= 2 &&
          Number.isInteger(q.correct) &&
          q.correct >= 0 &&
          q.correct < q.options.length
      );

      if (validQuestions.length === 0) {
        await bot.sendMessage(
          chatId,
          `A quiz is not possible for ${cveId} with the available CVE data.`
        );
        return;
      }

      await bot.sendMessage(
        chatId,
        `<b>🎯 Quiz: ${escapeHTML(cve.id)}</b> (${validQuestions.length} questions)`,
        { parse_mode: "HTML" }
      );

      for (const q of validQuestions) {
        await bot.sendPoll(
          chatId,
          truncate(q.question, 300),
          q.options.slice(0, 4).map((o) => truncate(o, 100)),
          {
            type: "quiz",
            correct_option_id: q.correct,
            explanation: q.explanation ? truncate(q.explanation, 200) : undefined,
            is_anonymous: false,
          }
        );
      }

      archiveCVEs([cve]);
      archiveQuiz(cve.id, { questions: validQuestions });
    } catch (err) {
      logger.error({ err, chatId, cveId }, "Quiz generation error");
      await bot.sendMessage(
        chatId,
        `I couldn't generate the quiz for ${cveId} right now. Please try again later.`
      );
    }
  };

  bot.on("callback_query", async (query) => {
    if (!query.data || !query.message) return;
    const [action, cveId] = query.data.split(":");
    if (action !== "quiz") return;

    await bot.answerCallbackQuery(query.id, { text: "Generating quiz..." });
    if (!cveId || !CVE_ID_REGEX.test(cveId)) {
      await bot.sendMessage(query.message.chat.id, "Invalid CVE ID for quiz.");
      return;
    }
    await sendQuizForCVE(query.message.chat.id, cveId);
  });

  bot.onText(/^\/quiz(?:\s+(.+))?$/i, async (msg, match) => {
    const chatId = msg.chat.id;
    const rawInput = match[1]?.trim();
    if (!rawInput) {
      await bot.sendMessage(
        chatId,
        "Please provide a complete CVE ID.\nUsage: /quiz CVE-YYYY-NNNN (e.g. /quiz CVE-2024-1234)"
      );
      return;
    }

    const cveId = rawInput.toUpperCase();
    if (!CVE_ID_REGEX.test(cveId)) {
      await bot.sendMessage(
        chatId,
        "Invalid CVE format. Please use the complete format: /quiz CVE-YYYY-NNNN (e.g. /quiz CVE-2024-1234)"
      );
      return;
    }

    await sendQuizForCVE(chatId, cveId);
  });
};
