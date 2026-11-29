const { GoogleGenAI } = require("@google/genai");
const logger = require("../utils/logger");

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const MODELS = [
  ...new Set([
    process.env.GEMINI_MODEL || "gemini-3.8-flash",
    process.env.GEMINI_FALLBACK_MODEL || "gemini-3.1-flash-lite",
    "gemini-flash-lite-latest",
  ]),
];

/**
 * Generates text using Gemini with automatic fallback across configured models.
 * Throws a clean error if all models fail.
 */
async function generateExplanation(prompt) {
  let lastError;

  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
      });
      if (!response?.text) {
        throw new Error(`Empty response from ${model}`);
      }
      return response.text;
    } catch (err) {
      lastError = err;
      logger.warn({ err, model }, "Gemini model failed, trying next fallback");
    }
  }

  logger.error({ err: lastError, models: MODELS }, "All Gemini models failed");
  throw new Error("All Gemini models are currently unavailable.");
}

module.exports = { generateExplanation, MODELS };
