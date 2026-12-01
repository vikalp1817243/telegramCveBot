const axios = require("axios");
const dayjs = require("dayjs");
const logger = require("../utils/logger");

const NVD_API_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0";
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const cache = new Map();

function isRetryableError(err) {
  if (!err.response) return true; // network / timeout
  const status = err.response.status;
  return status === 403 || status === 429 || status >= 500;
}

function getCVSS(cve) {
  const metrics = cve?.metrics;

  const metric =
    metrics?.cvssMetricV40?.[0] ||
    metrics?.cvssMetricV31?.[0] ||
    metrics?.cvssMetricV30?.[0] ||
    metrics?.cvssMetricV2?.[0];

  return {
    score: metric?.cvssData?.baseScore ?? "N/A",
    severity:
      metric?.cvssData?.baseSeverity ??
      metric?.baseSeverity ??
      "N/A",
  };
}

function mapCVEItem(v) {
  const cve = v?.cve;
  const { score, severity } = getCVSS(cve);
  const descriptions = Array.isArray(cve?.descriptions) ? cve.descriptions : [];
  const enDesc = descriptions.find((d) => d?.lang === "en" && d?.value)?.value;
  const anyDesc = descriptions.find((d) => d?.value)?.value;

  return {
    id: cve?.id ?? "Unknown",
    score,
    severity,
    description: enDesc || anyDesc || "No description",
  };
}

function pruneCache(now = Date.now()) {
  for (const [key, entry] of cache.entries()) {
    if (now - entry.ts >= CACHE_TTL_MS) {
      cache.delete(key);
    }
  }
  while (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

async function fetchCVEs(params) {
  const response = await axios.get(NVD_API_URL, {
    timeout: 10000,
    maxContentLength: MAX_RESPONSE_BYTES,
    maxBodyLength: MAX_RESPONSE_BYTES,
    headers: {
      apiKey: process.env.NVD_API_KEY,
    },
    params,
  });
  const vulnerabilities = Array.isArray(response.data?.vulnerabilities)
    ? response.data.vulnerabilities
    : [];
  return vulnerabilities.filter((v) => v?.cve?.id).map(mapCVEItem);
}

async function fetchCVEsWithRetry(params, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fetchCVEs(params);
    } catch (err) {
      if (attempt === retries || !isRetryableError(err)) {
        throw err;
      }
      const delayMs = 2000 * attempt;
      logger.warn(
        { err, attempt, retries, delayMs },
        "NVD request failed, retrying"
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function fetchCVEsCached(cacheKey, getParams) {
  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (cached && now - cached.ts < CACHE_TTL_MS) {
    logger.debug({ cacheKey }, "Serving NVD response from cache");
    return cached.data;
  }
  const data = await fetchCVEsWithRetry(getParams());
  if (cache.has(cacheKey)) cache.delete(cacheKey);
  pruneCache(Date.now());
  cache.set(cacheKey, { data, ts: Date.now() });
  return data;
}

async function getlatestCVEs() {
  return fetchCVEsCached("latest", () => ({
    resultsPerPage: 5,
    pubStartDate: dayjs().startOf("day").toISOString(),
    pubEndDate: dayjs().toISOString(),
  }));
}

async function getRecentCVEs(hours = 24, limit = 5) {
  return fetchCVEsCached(`recent:${hours}:${limit}`, () => ({
    resultsPerPage: limit,
    pubStartDate: dayjs().subtract(hours, "hour").toISOString(),
    pubEndDate: dayjs().toISOString(),
  }));
}

async function getCriticalCVEs(days = 7, limit = 5) {
  return fetchCVEsCached(`critical:${days}:${limit}`, () => ({
    resultsPerPage: limit,
    pubStartDate: dayjs().subtract(days, "day").toISOString(),
    pubEndDate: dayjs().toISOString(),
    cvssV3Severity: "CRITICAL",
  }));
}

async function getCVEById(id) {
  const results = await fetchCVEsCached(`cve:${id}`, () => ({ cveId: id }));
  return results[0] || null;
}

async function searchCVEs(keyword, limit = 10) {
  const safeKeyword = String(keyword || "").trim();
  if (!safeKeyword) return [];
  return fetchCVEsCached(`search:${safeKeyword.toLowerCase()}:${limit}`, () => ({
    resultsPerPage: limit,
    keywordSearch: safeKeyword,
  }));
}

module.exports = {
  getCVSS,
  mapCVEItem,
  getlatestCVEs,
  getRecentCVEs,
  getCriticalCVEs,
  getCVEById,
  searchCVEs,
};
