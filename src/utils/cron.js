const cron = require("node-cron");
const logger = require("./logger");

const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Schedules a cron job with expression validation, overlap protection, and error catching.
 */
function startCronJob({ envVar, defaultCron, label, onTick }) {
  const configured = process.env[envVar] || defaultCron;
  const isValid = cron.validate(configured);
  if (!isValid) {
    logger.warn(
      { envVar, schedule: configured, fallback: defaultCron },
      `Invalid ${envVar} expression, falling back to default`
    );
  }

  const activeSchedule = isValid ? configured : defaultCron;
  const timezone = process.env.TIMEZONE || DEFAULT_TIMEZONE;
  let inProgress = false;

  const task = cron.schedule(
    activeSchedule,
    () => {
      if (inProgress) {
        logger.warn({ label }, "Skipping cron tick: previous run still in progress");
        return;
      }
      inProgress = true;
      Promise.resolve()
        .then(() => onTick())
        .catch((err) => {
          logger.error({ err, label }, "Unhandled error in cron job");
        })
        .finally(() => {
          inProgress = false;
        });
    },
    { timezone }
  );

  logger.info({ schedule: activeSchedule, timezone }, `${label} active`);
  return task;
}

module.exports = { startCronJob };
