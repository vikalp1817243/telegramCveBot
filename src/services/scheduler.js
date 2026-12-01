const dayjs = require("dayjs");
const logger = require("../utils/logger");
const { sanitizeTelegramHTML } = require("../utils/format");
const { startCronJob } = require("../utils/cron");
const { getCombinedRecentCVEs } = require("./cveLookup");
const { generateDailyBriefing } = require("./gemini");
const { sendLongMessage, broadcastToChats } = require("./telegram");
const {
  getSubscribers,
  removeSubscriber,
  pruneCloudStore,
} = require("./storage");

const DEFAULT_CRON = "0 7 * * *";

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

  const combined = await getCombinedRecentCVEs({
    hours: 24,
    nvdLimit: 10,
    archiveLimit: 10,
    maxTotal: 15,
    archiveFetched: true,
    logContext: "Daily briefing",
  });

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

  const safeBriefing = sanitizeTelegramHTML(briefing);
  const message = `<b>☀️ Daily CVE Briefing — ${dayjs().format("YYYY-MM-DD")}</b>\n\n${safeBriefing}`;

  const delivered = await broadcastToChats(
    subscribers,
    (chatId) => sendLongMessage(bot, chatId, message, { parse_mode: "HTML" }),
    removeSubscriber,
    "Daily briefing"
  );

  logger.info(
    { cveCount: combined.length, subscriberCount: subscribers.length, delivered },
    "Daily AI briefing sent"
  );
}

/**
 * Starts the daily cron job (defaults to 7:00 AM IST).
 */
function startDailyScheduler(bot) {
  return startCronJob({
    envVar: "DAILY_CRON",
    defaultCron: DEFAULT_CRON,
    label: "Daily CVE scheduler",
    onTick: () => runDailyDigest(bot),
  });
}

module.exports = { startDailyScheduler, runDailyDigest };
