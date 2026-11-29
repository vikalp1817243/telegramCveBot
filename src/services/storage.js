const fs = require("fs");
const path = require("path");
const logger = require("../utils/logger");

const DATA_DIR = path.join(__dirname, "../../data");
const STORE_PATH = path.join(DATA_DIR, "store.json");
const MAX_SENT_HISTORY = 200;
const MAX_WATCHER_HISTORY = 100;

function readStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { subscribers: [], sentCveIds: [], watchers: [], watcherSentIds: [] };
    }
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return {
      subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
      sentCveIds: Array.isArray(parsed.sentCveIds) ? parsed.sentCveIds : [],
      watchers: Array.isArray(parsed.watchers) ? parsed.watchers : [],
      watcherSentIds: Array.isArray(parsed.watcherSentIds) ? parsed.watcherSentIds : [],
    };
  } catch (err) {
    logger.error({ err }, "Failed to read store");
    return { subscribers: [], sentCveIds: [], watchers: [], watcherSentIds: [] };
  }
}

function writeStore(store) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

function getSubscribers() {
  return readStore().subscribers;
}

/**
 * Adds a chatId to subscribers. Returns true if newly added, false if already subscribed.
 */
function addSubscriber(chatId) {
  const store = readStore();
  if (store.subscribers.includes(chatId)) {
    return false;
  }
  store.subscribers.push(chatId);
  writeStore(store);
  return true;
}

/**
 * Removes a chatId from subscribers. Returns true if removed, false if not found.
 */
function removeSubscriber(chatId) {
  const store = readStore();
  const next = store.subscribers.filter((id) => id !== chatId);
  if (next.length === store.subscribers.length) {
    return false;
  }
  store.subscribers = next;
  writeStore(store);
  return true;
}

function getSentCveIds() {
  return new Set(readStore().sentCveIds);
}

function markCvesSent(cveIds) {
  if (!cveIds || cveIds.length === 0) return;
  const store = readStore();
  const merged = [...new Set([...store.sentCveIds, ...cveIds])];
  store.sentCveIds = merged.slice(-MAX_SENT_HISTORY);
  writeStore(store);
}

function getWatchers() {
  return readStore().watchers;
}

function addWatcher(chatId) {
  const store = readStore();
  if (store.watchers.includes(chatId)) {
    return false;
  }
  store.watchers.push(chatId);
  writeStore(store);
  return true;
}

function removeWatcher(chatId) {
  const store = readStore();
  const next = store.watchers.filter((id) => id !== chatId);
  if (next.length === store.watchers.length) {
    return false;
  }
  store.watchers = next;
  writeStore(store);
  return true;
}

function getWatcherSentIds() {
  return new Set(readStore().watcherSentIds);
}

function markWatcherCvesSent(cveIds) {
  if (!cveIds || cveIds.length === 0) return;
  const store = readStore();
  const merged = [...new Set([...store.watcherSentIds, ...cveIds])];
  store.watcherSentIds = merged.slice(-MAX_WATCHER_HISTORY);
  writeStore(store);
}

module.exports = {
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
};
