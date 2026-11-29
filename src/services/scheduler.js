const cron = require("node-cron");
const dayjs = require("dayjs");
const logger = require("../utils/logger");
const { getRecentCVEs } = require("./nvd");
const { sendCVECard } = require("./telegram");
const {
  getSubscribers,
  removeSubscriber,
  getSentCveIds,
  markCvesSent,
} = require("./storage");

const DEFAULT_CRON = "0 7 * * *";
const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Fetches recent CVEs (last 24h), filters out previously sent ones,
 * and delivers cards to all subscribed chats.
 */
async function runDailyDigest(bot) {
  const subscribers = getSubscribers();
  if (subscribers.length === 0) {
    logger.info("Daily digest skipped: no subscribers.");
    return;
  }

  let cves;
  try {
    cves = await getRecentCVEs(24, 5);
  } catch (err) {
    logger.error({ err }, "Daily digest NVD fetch error");
    return;
  }

  const sentIds = getSentCveIds();
  const freshCves = cves.filter((cve) => !sentIds.has(cve.id));

  if (freshCves.length === 0) {
    logger.info("Daily digest: no new CVEs to send.");
    return;
  }

  const header = `<b>☀️ Daily CVE Digest (${dayjs().format("YYYY-MM-DD")})</b>`;

  for (const chatId of subscribers) {
    try {
      await bot.sendMessage(chatId, header, { parse_mode: "HTML" });
      for (const cve of freshCves) {
        await sendCVECard(bot, chatId, cve);
      }
    } catch (err) {
      const status = err.response?.statusCode;
      logger.error({ err, chatId }, "Daily digest send error");
      // Remove subscriber if they blocked the bot or chat no longer exists
      if (status === 403 || status === 400) {
        removeSubscriber(chatId);
      }
    }
  }

  markCvesSent(freshCves.map((c) => c.id));
  logger.info(
    { cveCount: freshCves.length, subscriberCount: subscribers.length },
    "Daily digest sent"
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
