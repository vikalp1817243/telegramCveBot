const cron = require("node-cron");
const logger = require("../utils/logger");
const { getLatestFromCveNow, getCveNowDetails } = require("./cvenow");
const { sendWatcherCVECard } = require("./telegram");
const {
  getWatchers,
  removeWatcher,
  getWatcherSentIds,
  markWatcherCvesSent,
  archiveCVEs,
} = require("./storage");

const DEFAULT_WATCH_CRON = "*/30 * * * *";
const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Fetches top 5 CVEs from cve.now, filters out duplicates against the seen set,
 * fetches full details for unique new CVEs, and sends detailed cards to watchers.
 */
async function runLiveWatcher(bot) {
  const watchers = getWatchers();
  if (watchers.length === 0) {
    logger.debug("Live watcher skipped: no active watchers.");
    return;
  }

  let latest;
  try {
    latest = await getLatestFromCveNow(5);
  } catch (err) {
    logger.error({ err }, "Live watcher cve.now fetch error");
    return;
  }

  const seenIds = getWatcherSentIds();
  const uniqueNew = latest.filter((cve) => cve?.id && !seenIds.has(cve.id));

  if (uniqueNew.length === 0) {
    logger.info("Live watcher: no new unique CVEs.");
    return;
  }

  const detailedCves = await Promise.all(
    uniqueNew.map(async (summary) => {
      const full = await getCveNowDetails(summary.id);
      return full ? { ...summary, ...full } : summary;
    })
  );

  for (const chatId of watchers) {
    try {
      for (const cve of detailedCves) {
        await sendWatcherCVECard(bot, chatId, cve);
      }
    } catch (err) {
      const status = err.response?.statusCode;
      logger.error({ err, chatId }, "Live watcher send error");
      if (status === 403 || status === 400) {
        removeWatcher(chatId);
      }
    }
  }

  markWatcherCvesSent(uniqueNew.map((c) => c.id));
  archiveCVEs(detailedCves);
  logger.info(
    { newCount: uniqueNew.length, watcherCount: watchers.length },
    "Live watcher sent unique CVEs"
  );
}

/**
 * Starts the 30-minute live CVE watcher cron job.
 */
function startLiveWatcher(bot) {
  const schedule = process.env.WATCH_CRON || DEFAULT_WATCH_CRON;
  const timezone = process.env.TIMEZONE || DEFAULT_TIMEZONE;

  const activeSchedule = cron.validate(schedule) ? schedule : DEFAULT_WATCH_CRON;
  if (activeSchedule !== schedule) {
    logger.warn(
      { schedule, fallback: DEFAULT_WATCH_CRON },
      "Invalid WATCH_CRON expression, falling back to default"
    );
  }

  const task = cron.schedule(
    activeSchedule,
    () => {
      runLiveWatcher(bot);
    },
    { timezone }
  );

  logger.info({ schedule: activeSchedule, timezone }, "Live CVE watcher active");
  return task;
}

module.exports = { startLiveWatcher, runLiveWatcher };
