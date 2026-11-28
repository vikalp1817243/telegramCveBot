const cron = require("node-cron");
const dayjs = require("dayjs");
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
    console.log("Daily digest skipped: no subscribers.");
    return;
  }

  let cves;
  try {
    cves = await getRecentCVEs(24, 5);
  } catch (err) {
    console.error("Daily digest NVD fetch error:", err.message);
    return;
  }

  const sentIds = getSentCveIds();
  const freshCves = cves.filter((cve) => !sentIds.has(cve.id));

  if (freshCves.length === 0) {
    console.log("Daily digest: no new CVEs to send.");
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
      console.error(`Daily digest send error for ${chatId}:`, err.message);
      // Remove subscriber if they blocked the bot or chat no longer exists
      if (status === 403 || status === 400) {
        removeSubscriber(chatId);
      }
    }
  }

  markCvesSent(freshCves.map((c) => c.id));
  console.log(
    `Daily digest sent ${freshCves.length} CVE(s) to ${subscribers.length} subscriber(s).`
  );
}

/**
 * Starts the daily cron job (defaults to 7:00 AM IST).
 */
function startDailyScheduler(bot) {
  const schedule = process.env.DAILY_CRON || DEFAULT_CRON;
  const timezone = process.env.TIMEZONE || DEFAULT_TIMEZONE;

  if (!cron.validate(schedule)) {
    console.error(`Invalid DAILY_CRON expression "${schedule}", falling back to ${DEFAULT_CRON}`);
  }

  const activeSchedule = cron.validate(schedule) ? schedule : DEFAULT_CRON;
  const task = cron.schedule(
    activeSchedule,
    () => {
      runDailyDigest(bot);
    },
    { timezone }
  );

  console.log(`Daily CVE scheduler active (${activeSchedule}, ${timezone})`);
  return task;
}

module.exports = { startDailyScheduler, runDailyDigest };
