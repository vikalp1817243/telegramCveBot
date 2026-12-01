const { getCVEById } = require("./nvd");
const { getCveNowDetails } = require("./cvenow");

/**
 * Looks up a CVE from NVD first, falling back to cve.now if NVD has not published it yet.
 */
async function getCVEByIdWithFallback(cveId) {
  const nvdCve = await getCVEById(cveId);
  if (nvdCve) return nvdCve;

  const cveNow = await getCveNowDetails(cveId);
  if (!cveNow) return null;

  return {
    id: cveNow.id,
    score: cveNow.score ?? "N/A",
    severity: cveNow.severity ?? "N/A",
    description: cveNow.description || cveNow.title || "No description",
  };
}

module.exports = { getCVEByIdWithFallback };
