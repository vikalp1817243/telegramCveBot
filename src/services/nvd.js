const axios = require("axios");
const dayjs = require("dayjs");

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
  const response = await axios.get(
    "https://services.nvd.nist.gov/rest/json/cves/2.0",
    {
      timeout: 10000,
      headers: {
        apiKey: process.env.NVD_API_KEY,
      },
      params,
    }
  );
  const vulnerabilities = response.data?.vulnerabilities || [];
  return vulnerabilities.map(mapCVEItem);
}

async function getlatestCVEs() {
  return fetchCVEs({
    resultsPerPage: 5,
    pubStartDate: dayjs().startOf("day").toISOString(),
    pubEndDate: dayjs().toISOString(),
  });
}

async function getRecentCVEs(hours = 24, limit = 5) {
  return fetchCVEs({
    resultsPerPage: limit,
    pubStartDate: dayjs().subtract(hours, "hour").toISOString(),
    pubEndDate: dayjs().toISOString(),
  });
}

async function getCriticalCVEs(days = 7, limit = 5) {
  return fetchCVEs({
    resultsPerPage: limit,
    pubStartDate: dayjs().subtract(days, "day").toISOString(),
    pubEndDate: dayjs().toISOString(),
    cvssV3Severity: "CRITICAL",
  });
}

async function getCVEById(id) {
  const response = await axios.get(
    "https://services.nvd.nist.gov/rest/json/cves/2.0",
    {
      timeout: 10000,
      headers: {
        apiKey: process.env.NVD_API_KEY,
      },
      params: {
        cveId: id,
      },
    }
  );
  const v = response.data?.vulnerabilities?.[0];
  if (!v) {
    return null;
  }
  const cvss = getCVSS(v.cve);
  return {
    id: v.cve.id,
    score: cvss.score,
    severity: cvss.severity,
    description:
      v.cve.descriptions?.find((d) => d.lang === "en")?.value ||
      "No description",
  };
}
module.exports = { getlatestCVEs, getRecentCVEs, getCriticalCVEs, getCVEById };