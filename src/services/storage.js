const fs = require("fs");
const path = require("path");
const dayjs = require("dayjs");
const logger = require("../utils/logger");

const DATA_DIR = path.join(__dirname, "../../data");
const STORE_PATH = path.join(DATA_DIR, "store.json");
const ARCHIVE_PATH = path.join(DATA_DIR, "archive.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");

const RETENTION_DAYS = 7;
const MAX_SENT_HISTORY = 200;
const MAX_WATCHER_HISTORY = 100;
const MAX_ARCHIVED_CVES = 500;
const MAX_ARCHIVED_EXPLANATIONS = 300;
const MAX_ARCHIVED_QUIZZES = 300;
const ALLOWED_BACKUP_SOURCES = new Set(["all", "cloud", "local"]);

function ensureDataDir(dir = DATA_DIR) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback();
    const raw = fs.readFileSync(filePath, "utf8");
    if (!raw.trim()) return fallback();
    return JSON.parse(raw);
  } catch (err) {
    logger.error({ err, filePath }, "Failed to read JSON file");
    try {
      if (fs.existsSync(filePath)) {
        fs.copyFileSync(filePath, `${filePath}.corrupt.${Date.now()}`);
      }
    } catch (copyErr) {
      logger.warn({ err: copyErr, filePath }, "Failed to preserve corrupt JSON file");
    }
    return fallback();
  }
}

function writeJson(filePath, data, { pretty = true } = {}) {
  ensureDataDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  try {
    fs.writeFileSync(tmpPath, payload, "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (_) {
      // ignore cleanup error
    }
    throw err;
  }
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

function pruneObjectEntries(obj, maxEntries) {
  const entries = Object.entries(obj);
  if (entries.length <= maxEntries) return obj;
  return Object.fromEntries(entries.slice(-maxEntries));
}

function emptyStore() {
  return { subscribers: [], sentCveIds: [], watchers: [], watcherSentIds: [] };
}

function readStore() {
  const parsed = readJson(STORE_PATH, emptyStore);
  const safe = isPlainObject(parsed) ? parsed : {};
  return {
    subscribers: Array.isArray(safe.subscribers) ? safe.subscribers : [],
    sentCveIds: Array.isArray(safe.sentCveIds) ? safe.sentCveIds : [],
    watchers: Array.isArray(safe.watchers) ? safe.watchers : [],
    watcherSentIds: Array.isArray(safe.watcherSentIds) ? safe.watcherSentIds : [],
  };
}

function writeStore(store) {
  writeJson(STORE_PATH, store, { pretty: true });
}

function emptyArchive() {
  return { cves: {}, explanations: {}, quizzes: {} };
}

function readArchive() {
  const parsed = readJson(ARCHIVE_PATH, emptyArchive);
  const safe = isPlainObject(parsed) ? parsed : {};
  return {
    cves: isPlainObject(safe.cves) ? safe.cves : {},
    explanations: isPlainObject(safe.explanations) ? safe.explanations : {},
    quizzes: isPlainObject(safe.quizzes) ? safe.quizzes : {},
  };
}

function writeArchive(archive) {
  writeJson(ARCHIVE_PATH, archive, { pretty: false });
}

function extractId(entry) {
  return typeof entry === "string" ? entry : entry?.id;
}

function mergeTimestampedIds(existing, newIds, maxLen) {
  const now = Date.now();
  const cutoff = dayjs().subtract(RETENTION_DAYS, "day").valueOf();
  const byId = new Map();

  for (const entry of existing) {
    const id = extractId(entry);
    const ts = typeof entry === "object" && entry?.ts ? entry.ts : now;
    if (id && ts > cutoff) {
      byId.set(id, { id, ts });
    }
  }
  for (const id of newIds) {
    if (id) byId.set(id, { id, ts: now });
  }

  return Array.from(byId.values()).slice(-maxLen);
}

function pruneCloudStore() {
  const store = readStore();
  const cutoff = dayjs().subtract(RETENTION_DAYS, "day").valueOf();
  const now = Date.now();

  const pruneList = (list) =>
    list
      .map((entry) => {
        const id = extractId(entry);
        const ts = typeof entry === "object" && entry?.ts ? entry.ts : now;
        return id ? { id, ts } : null;
      })
      .filter((entry) => entry && entry.ts > cutoff);

  store.sentCveIds = pruneList(store.sentCveIds);
  store.watcherSentIds = pruneList(store.watcherSentIds);
  writeStore(store);
}

function addToList(listKey, chatId) {
  const store = readStore();
  if (store[listKey].includes(chatId)) return false;
  store[listKey].push(chatId);
  writeStore(store);
  return true;
}

function removeFromList(listKey, chatId) {
  const store = readStore();
  const next = store[listKey].filter((id) => id !== chatId);
  if (next.length === store[listKey].length) return false;
  store[listKey] = next;
  writeStore(store);
  return true;
}

function getSubscribers() {
  return readStore().subscribers;
}

function addSubscriber(chatId) {
  return addToList("subscribers", chatId);
}

function removeSubscriber(chatId) {
  return removeFromList("subscribers", chatId);
}

function getSentCveIds() {
  return new Set(readStore().sentCveIds.map(extractId).filter(Boolean));
}

function markCvesSent(cveIds) {
  if (!cveIds || cveIds.length === 0) return;
  const store = readStore();
  store.sentCveIds = mergeTimestampedIds(store.sentCveIds, cveIds, MAX_SENT_HISTORY);
  writeStore(store);
}

function getWatchers() {
  return readStore().watchers;
}

function addWatcher(chatId) {
  return addToList("watchers", chatId);
}

function removeWatcher(chatId) {
  return removeFromList("watchers", chatId);
}

function getWatcherSentIds() {
  return new Set(readStore().watcherSentIds.map(extractId).filter(Boolean));
}

function markWatcherCvesSent(cveIds) {
  if (!cveIds || cveIds.length === 0) return;
  const store = readStore();
  store.watcherSentIds = mergeTimestampedIds(
    store.watcherSentIds,
    cveIds,
    MAX_WATCHER_HISTORY
  );
  writeStore(store);
}

function archiveCVEs(cves) {
  if (!Array.isArray(cves) || cves.length === 0) return;
  const archive = readArchive();
  const archivedAt = new Date().toISOString();
  for (const cve of cves) {
    if (!cve?.id) continue;
    archive.cves[cve.id] = {
      ...(archive.cves[cve.id] || {}),
      ...cve,
      archivedAt,
    };
  }
  archive.cves = pruneObjectEntries(archive.cves, MAX_ARCHIVED_CVES);
  writeArchive(archive);
}

function archiveExplanation(cveId, type, text) {
  if (!cveId || !type || !text) return;
  const archive = readArchive();
  if (!isPlainObject(archive.explanations[cveId])) {
    archive.explanations[cveId] = {};
  }
  archive.explanations[cveId][type] = {
    text,
    generatedAt: new Date().toISOString(),
  };
  archive.explanations = pruneObjectEntries(archive.explanations, MAX_ARCHIVED_EXPLANATIONS);
  writeArchive(archive);
}

function getRecentArchivedCVEs(limit = 20) {
  if (!Number.isFinite(limit) || limit <= 0) return [];
  const archive = readArchive();
  return Object.values(archive.cves).slice(-Math.floor(limit));
}

function archiveQuiz(cveId, quiz) {
  if (!cveId || !quiz) return;
  const archive = readArchive();
  archive.quizzes[cveId] = {
    ...quiz,
    generatedAt: new Date().toISOString(),
  };
  archive.quizzes = pruneObjectEntries(archive.quizzes, MAX_ARCHIVED_QUIZZES);
  writeArchive(archive);
}

function createBackup(source = "all") {
  if (!ALLOWED_BACKUP_SOURCES.has(source)) {
    throw new Error(`Invalid backup source: ${source}`);
  }
  ensureDataDir(BACKUP_DIR);
  const timestamp = dayjs().format("YYYY-MM-DD_HH-mm-ss");
  const backupPath = path.join(BACKUP_DIR, `backup_${source}_${timestamp}.json`);

  const data = {
    backupMeta: { source, timestamp, version: "1.0" },
  };
  if (source === "cloud" || source === "all") {
    data.cloudStore = readStore();
  }
  if (source === "local" || source === "all") {
    data.localArchive = readArchive();
  }

  writeJson(backupPath, data, { pretty: true });
  return backupPath;
}

function getStorageStats() {
  const store = readStore();
  const archive = readArchive();
  const backupCount = fs.existsSync(BACKUP_DIR)
    ? fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".json")).length
    : 0;

  return {
    archivedCves: Object.keys(archive.cves).length,
    savedExplanations: Object.keys(archive.explanations).length,
    cloudSentIds: store.sentCveIds.length,
    cloudWatcherIds: store.watcherSentIds.length,
    backupCount,
  };
}

module.exports = {
  ARCHIVE_PATH,
  getSubscribers,
  addSubscriber,
  removeSubscriber,
  getSentCveIds,
  markCvesSent,
  getWatchers,
  addWatcher,
  removeWatcher,
  getWatcherSentIds,
  markWatcherCvesSent,
  pruneCloudStore,
  archiveCVEs,
  archiveExplanation,
  getRecentArchivedCVEs,
  archiveQuiz,
  createBackup,
  getStorageStats,
};
