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

function ensureDataDir(dir = DATA_DIR) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback();
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    logger.error({ err, filePath }, "Failed to read JSON file");
    return fallback();
  }
}

function writeJson(filePath, data) {
  ensureDataDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function emptyStore() {
  return { subscribers: [], sentCveIds: [], watchers: [], watcherSentIds: [] };
}

function readStore() {
  const parsed = readJson(STORE_PATH, emptyStore);
  return {
    subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
    sentCveIds: Array.isArray(parsed.sentCveIds) ? parsed.sentCveIds : [],
    watchers: Array.isArray(parsed.watchers) ? parsed.watchers : [],
    watcherSentIds: Array.isArray(parsed.watcherSentIds) ? parsed.watcherSentIds : [],
  };
}

function writeStore(store) {
  writeJson(STORE_PATH, store);
}

function emptyArchive() {
  return { cves: {}, explanations: {} };
}

function readArchive() {
  const parsed = readJson(ARCHIVE_PATH, emptyArchive);
  return {
    cves: parsed.cves && typeof parsed.cves === "object" ? parsed.cves : {},
    explanations:
      parsed.explanations && typeof parsed.explanations === "object"
        ? parsed.explanations
        : {},
  };
}

function writeArchive(archive) {
  writeJson(ARCHIVE_PATH, archive);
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
  writeArchive(archive);
}

function archiveExplanation(cveId, type, text) {
  if (!cveId || !type || !text) return;
  const archive = readArchive();
  if (!archive.explanations[cveId]) {
    archive.explanations[cveId] = {};
  }
  archive.explanations[cveId][type] = {
    text,
    generatedAt: new Date().toISOString(),
  };
  writeArchive(archive);
}

function getRecentArchivedCVEs(limit = 20) {
  const archive = readArchive();
  return Object.values(archive.cves).slice(-limit);
}

function archiveQuiz(cveId, quiz) {
  if (!cveId || !quiz) return;
  const archive = readArchive();
  if (!archive.quizzes || typeof archive.quizzes !== "object") {
    archive.quizzes = {};
  }
  archive.quizzes[cveId] = {
    ...quiz,
    generatedAt: new Date().toISOString(),
  };
  writeArchive(archive);
}

function createBackup(source = "all") {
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

  writeJson(backupPath, data);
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
