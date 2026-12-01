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

/**
 * Strips optional markdown code fences and parses JSON from a Gemini response.
 */
function parseAIJson(text) {
  const cleaned = String(text)
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Generates a single morning threat intelligence briefing from recent CVEs.
 */
async function generateDailyBriefing(cves) {
  const cveList = cves
    .map((c) => `- ${c.id} (${c.severity}, CVSS ${c.score}): ${c.description}`)
    .join("\n");

  const prompt = `
    You are a cybersecurity threat intelligence analyst.
    Summarize today's CVE landscape for a security professional.

    Recent CVEs:
    ${cveList}

    Provide:
    1. <b>🌐 Today's Threat Landscape</b> — 2-3 sentence overview
    2. <b>⚡ Most Actionable</b> — Which CVE needs attention first and why
    3. <b>📊 Pattern Watch</b> — Any trends (same vendor, same vuln type, etc.)
    4. <b>🎯 Your Takeaway</b> — One thing to check/patch/learn today

    Format as Telegram HTML. Use only <b>, <i>, <code>, <pre> tags.
    Keep it under 1500 characters.
  `;

  return generateExplanation(prompt);
}

/**
 * Estimates severity for an unscored NVD CVE. Returns null on failure or if already scored.
 */
async function estimateSeverity(cve) {
  if (!cve || (cve.score !== "N/A" && cve.score !== null && cve.score !== undefined)) {
    return null;
  }

  const prompt = `
    This CVE has no CVSS score yet. Based on the description alone,
    estimate the likely severity category and explain why in one short sentence.

    CVE: ${cve.id}
    Description: ${cve.description}

    Return ONLY valid JSON (no markdown, no code fences):
    {"estimated_severity": "CRITICAL|HIGH|MEDIUM|LOW", "reasoning": "..."}
  `;

  try {
    const raw = await generateExplanation(prompt);
    const parsed = parseAIJson(raw);
    if (!parsed?.estimated_severity || !parsed?.reasoning) return null;
    return parsed;
  } catch (err) {
    logger.warn({ err, cveId: cve.id }, "AI severity estimation failed");
    return null;
  }
}

module.exports = {
  generateExplanation,
  parseAIJson,
  generateDailyBriefing,
  estimateSeverity,
  MODELS,
};
