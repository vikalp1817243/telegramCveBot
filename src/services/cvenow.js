const axios = require("axios");
const logger = require("../utils/logger");

const CVENOW_API_URL = "https://api.cveledger.app/v1";
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

/**
 * Fetches the top `limit` CVEs published today from cve.now.
 */
async function getLatestFromCveNow(limit = 5) {
  const response = await axios.get(`${CVENOW_API_URL}/cves`, {
    timeout: 10000,
    maxContentLength: MAX_RESPONSE_BYTES,
    maxBodyLength: MAX_RESPONSE_BYTES,
    params: {
      range: "today",
      pageSize: limit,
    },
  });
  return Array.isArray(response.data?.items) ? response.data.items : [];
}

/**
 * Fetches full CVE details from cve.now for a given CVE ID.
 * Falls back to null if the detail lookup fails.
 */
async function getCveNowDetails(id) {
  if (!id || typeof id !== "string") return null;
  try {
    const response = await axios.get(`${CVENOW_API_URL}/cves/${encodeURIComponent(id)}`, {
      timeout: 10000,
      maxContentLength: MAX_RESPONSE_BYTES,
      maxBodyLength: MAX_RESPONSE_BYTES,
    });
    const data = response.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return null;
    }
    return data;
  } catch (err) {
    logger.warn({ err, cveId: id }, "Failed to fetch full cve.now details, using summary");
    return null;
  }
}

module.exports = {
  getLatestFromCveNow,
  getCveNowDetails,
};
