const { GoogleGenAI } = require("@google/genai");
const logger = require("../utils/logger");
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function generateExplanation(prompt) {
    try{
        const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: prompt,
        });
        return response.text;
    }catch(error){
        logger.warn({ err: error }, "3.8 Flash failed, trying fallback...");
        const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: prompt,
        });
        return response.text;
    };
}

module.exports = { generateExplanation };