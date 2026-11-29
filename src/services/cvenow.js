const axios = require("axios");
const logger = require("../utils/logger");

const CVENOW_API_URL = "https://api.cveledger.app/v1";

/**
 * Fetches the top `limit` CVEs published today from cve.now.
 */
async function getLatestFromCveNow(limit = 5) {
  const response = await axios.get(`${CVENOW_API_URL}/cves`, {
    timeout: 10000,
    params: {
      range: "today",
      pageSize: limit,
    },
  });
  return response.data?.items || [];
}

/**
 * Fetches full CVE details from cve.now for a given CVE ID.
 * Falls back to null if the detail lookup fails.
 */
async function getCveNowDetails(id) {
  try {
    const response = await axios.get(`${CVENOW_API_URL}/cves/${encodeURIComponent(id)}`, {
      timeout: 10000,
    });
    return response.data || null;
  } catch (err) {
    logger.warn({ err, cveId: id }, "Failed to fetch full cve.now details, using summary");
    return null;
  }
}

module.exports = {
  getLatestFromCveNow,
  getCveNowDetails,
};
