const logger = require("../utils/logger");
const { getCVEById, getRecentCVEs } = require("./nvd");
const { getCveNowDetails } = require("./cvenow");
const { archiveCVEs, getRecentArchivedCVEs } = require("./storage");

function normalizeCVE(cve) {
  if (!cve || !cve.id) return null;
  return {
    id: String(cve.id),
    score: cve.score ?? "N/A",
    severity: cve.severity ?? "N/A",
    description: cve.description || cve.title || "No description",
  };
}

/**
 * Looks up a CVE from NVD first, falling back to cve.now if NVD has not published it yet.
 */
async function getCVEByIdWithFallback(cveId) {
  if (!cveId || typeof cveId !== "string") return null;

  const nvdCve = await getCVEById(cveId);
  if (nvdCve) return nvdCve;

  const cveNow = await getCveNowDetails(cveId);
  return normalizeCVE(cveNow);
}

/**
 * Fetches recent CVEs from NVD (with optional archiving) and merges them with
 * locally archived CVEs, deduplicating by CVE ID.
 */
async function getCombinedRecentCVEs({
  hours = 24,
  nvdLimit = 10,
  archiveLimit = 10,
  maxTotal = 15,
  archiveFetched = false,
  logContext = "CVE lookup",
} = {}) {
  let nvdCves = [];
  try {
    nvdCves = await getRecentCVEs(hours, nvdLimit);
    if (archiveFetched && nvdCves.length > 0) {
      archiveCVEs(nvdCves);
    }
  } catch (err) {
    logger.warn({ err }, `${logContext} NVD fetch failed, using local archive fallback`);
  }

  const archived = getRecentArchivedCVEs(archiveLimit);
  const byId = new Map();
  for (const cve of [...archived, ...nvdCves]) {
    const normalized = normalizeCVE(cve);
    if (normalized) {
      byId.set(normalized.id, normalized);
    }
  }

  return Array.from(byId.values()).slice(-maxTotal);
}

module.exports = {
  normalizeCVE,
  getCVEByIdWithFallback,
  getCombinedRecentCVEs,
};
