const cron = require("node-cron");
const dayjs = require("dayjs");
const logger = require("../utils/logger");
const { getRecentCVEs } = require("./nvd");
const { generateDailyBriefing } = require("./gemini");
const { sendLongMessage } = require("./telegram");
const {
  getSubscribers,
  removeSubscriber,
  pruneCloudStore,
  archiveCVEs,
  getRecentArchivedCVEs,
} = require("./storage");

const DEFAULT_CRON = "0 7 * * *";
const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Generates and sends a single AI Morning Threat Briefing for the last 24h
 * (combining NVD recent CVEs and locally archived CVEs) to all subscribers.
 */
async function runDailyDigest(bot) {
  pruneCloudStore();

  const subscribers = getSubscribers();
  if (subscribers.length === 0) {
    logger.info("Daily briefing skipped: no subscribers.");
    return;
  }

  let nvdCves = [];
  try {
    nvdCves = await getRecentCVEs(24, 10);
    archiveCVEs(nvdCves);
  } catch (err) {
    logger.warn({ err }, "Daily briefing NVD fetch failed, using local archive fallback");
  }

  const archived = getRecentArchivedCVEs(10);
  const byId = new Map();
  for (const cve of [...archived, ...nvdCves]) {
    if (cve?.id) {
      byId.set(cve.id, {
        id: cve.id,
        severity: cve.severity ?? "N/A",
        score: cve.score ?? "N/A",
        description: cve.description || cve.title || "No description",
      });
    }
  }

  const combined = Array.from(byId.values()).slice(-15);
  if (combined.length === 0) {
    logger.info("Daily briefing skipped: no recent CVEs available.");
    return;
  }

  let briefing;
  try {
    briefing = await generateDailyBriefing(combined);
  } catch (err) {
    logger.error({ err }, "Daily briefing AI generation failed");
    return;
  }

  const message = `<b>☀️ Daily CVE Briefing — ${dayjs().format("YYYY-MM-DD")}</b>\n\n${briefing}`;

  for (const chatId of subscribers) {
    try {
      await sendLongMessage(bot, chatId, message, { parse_mode: "HTML" });
    } catch (err) {
      const status = err.response?.statusCode;
      logger.error({ err, chatId }, "Daily briefing send error");
      if (status === 403 || status === 400) {
        removeSubscriber(chatId);
      }
    }
  }

  logger.info(
    { cveCount: combined.length, subscriberCount: subscribers.length },
    "Daily AI briefing sent"
  );
}

/**
 * Starts the daily cron job (defaults to 7:00 AM IST).
 */
function startDailyScheduler(bot) {
  const schedule = process.env.DAILY_CRON || DEFAULT_CRON;
  const timezone = process.env.TIMEZONE || DEFAULT_TIMEZONE;

  if (!cron.validate(schedule)) {
    logger.warn({ schedule, fallback: DEFAULT_CRON }, "Invalid DAILY_CRON expression, falling back to default");
  }

  const activeSchedule = cron.validate(schedule) ? schedule : DEFAULT_CRON;
  const task = cron.schedule(
    activeSchedule,
    () => {
      runDailyDigest(bot);
    },
    { timezone }
  );

  logger.info({ schedule: activeSchedule, timezone }, "Daily CVE scheduler active");
  return task;
}

module.exports = { startDailyScheduler, runDailyDigest };
