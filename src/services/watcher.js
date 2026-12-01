const logger = require("../utils/logger");
const { startCronJob } = require("../utils/cron");
const { getLatestFromCveNow, getCveNowDetails } = require("./cvenow");
const { sendWatcherCVECard, isPermanentChatError } = require("./telegram");
const {
  getWatchers,
  removeWatcher,
  getWatcherSentIds,
  markWatcherCvesSent,
  archiveCVEs,
} = require("./storage");

const DEFAULT_WATCH_CRON = "*/30 * * * *";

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

  archiveCVEs(detailedCves);

  const deliveredIds = new Set();
  for (const chatId of watchers) {
    for (const cve of detailedCves) {
      try {
        await sendWatcherCVECard(bot, chatId, cve);
        deliveredIds.add(cve.id);
      } catch (err) {
        logger.error({ err, chatId, cveId: cve.id }, "Live watcher send error");
        if (isPermanentChatError(err)) {
          removeWatcher(chatId);
          break;
        }
      }
    }
  }

  if (deliveredIds.size > 0) {
    markWatcherCvesSent(Array.from(deliveredIds));
  }

  logger.info(
    { newCount: uniqueNew.length, deliveredCount: deliveredIds.size, watcherCount: watchers.length },
    "Live watcher completed"
  );
}

/**
 * Starts the 30-minute live CVE watcher cron job.
 */
function startLiveWatcher(bot) {
  return startCronJob({
    envVar: "WATCH_CRON",
    defaultCron: DEFAULT_WATCH_CRON,
    label: "Live CVE watcher",
    onTick: () => runLiveWatcher(bot),
  });
}

module.exports = { startLiveWatcher, runLiveWatcher };
