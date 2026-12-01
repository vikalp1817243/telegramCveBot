const axios = require("axios");
const dayjs = require("dayjs");
const logger = require("../utils/logger");

const NVD_API_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0";
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

function isRetryableError(err) {
  if (!err.response) return true; // network / timeout
  const status = err.response.status;
  return status === 403 || status === 429 || status >= 500;
}

function getCVSS(cve) {
  const metrics = cve.metrics;

  const metric =
    metrics?.cvssMetricV40?.[0] ||
    metrics?.cvssMetricV31?.[0] ||
    metrics?.cvssMetricV30?.[0] ||
    metrics?.cvssMetricV2?.[0];

  return{
    score: metric?.cvssData?.baseScore ?? "N/A",
    severity:
      metric?.cvssData?.baseSeverity ??
      metric?.baseSeverity ??
      "N/A",
  };
}

function mapCVEItem(v) {
  const { score, severity } = getCVSS(v.cve);
  return {
    id: v.cve.id,
    score,
    severity,
    description:
      v.cve.descriptions?.find((d) => d.lang === "en")?.value ||
      "No description",
  };
}

async function fetchCVEs(params) {
  const response = await axios.get(NVD_API_URL, {
    timeout: 10000,
    headers: {
      apiKey: process.env.NVD_API_KEY,
    },
    params,
  });
  const vulnerabilities = response.data?.vulnerabilities || [];
  return vulnerabilities.map(mapCVEItem);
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
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    logger.debug({ cacheKey }, "Serving NVD response from cache");
    return cached.data;
  }
  const data = await fetchCVEsWithRetry(getParams());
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
  return fetchCVEsCached(`search:${keyword.toLowerCase()}:${limit}`, () => ({
    resultsPerPage: limit,
    keywordSearch: keyword,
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