const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  escapeHTML,
  getSeverityIcon,
  formatCVSSVector,
} = require("../src/utils/format");
const { getCVSS, mapCVEItem } = require("../src/services/nvd");
const { parseAIJson } = require("../src/services/gemini");
const storage = require("../src/services/storage");

describe("format utils", () => {
  it("escapes HTML special characters", () => {
    assert.equal(
      escapeHTML('<script>alert("x" & 1)</script>'),
      '&lt;script&gt;alert("x" &amp; 1)&lt;/script&gt;'
    );
  });

  it("returns expected severity icons", () => {
    assert.equal(getSeverityIcon("critical"), "🔴");
    assert.equal(getSeverityIcon("HIGH"), "🟠");
    assert.equal(getSeverityIcon("MEDIUM"), "🟡");
    assert.equal(getSeverityIcon("LOW"), "🟢");
    assert.equal(getSeverityIcon(undefined), "⚪");
  });

  it("formats CVSS 4.0 vector into 2-column rows", () => {
    const out = formatCVSSVector("CVSS:4.0/AV:N/AC:L/PR:N/VA:H/E:P");
    assert.match(out, /Attack Vector\s+Network/);
    assert.match(out, /Complexity\s+Low/);
    assert.match(out, /Exploit Mat\.\s+POC/);
  });
});

describe("nvd mapping", () => {
  it("extracts CVSS v3.1 score and severity", () => {
    const res = getCVSS({
      metrics: {
        cvssMetricV31: [{ cvssData: { baseScore: 9.8, baseSeverity: "CRITICAL" } }],
      },
    });
    assert.deepEqual(res, { score: 9.8, severity: "CRITICAL" });
  });

  it("falls back to N/A when metrics are missing", () => {
    assert.deepEqual(getCVSS({}), { score: "N/A", severity: "N/A" });
  });

  it("maps an NVD vulnerability item", () => {
    const item = mapCVEItem({
      cve: {
        id: "CVE-2026-1000",
        metrics: {},
        descriptions: [{ lang: "en", value: "Test issue" }],
      },
    });
    assert.deepEqual(item, {
      id: "CVE-2026-1000",
      score: "N/A",
      severity: "N/A",
      description: "Test issue",
    });
  });
});

describe("gemini JSON parsing", () => {
  it("parses plain and markdown-fenced JSON", () => {
    const plain = parseAIJson('{"estimated_severity":"HIGH","reasoning":"RCE"}');
    assert.equal(plain.estimated_severity, "HIGH");

    const fenced = parseAIJson('```json\n{"questions":[{"question":"Q1"}]}\n```');
    assert.equal(fenced.questions[0].question, "Q1");
  });
});

describe("hybrid storage", () => {
  const dataDir = path.join(__dirname, "../data");
  const storePath = path.join(dataDir, "store.json");
  const archivePath = path.join(dataDir, "archive.json");
  let origStore = null;
  let origArchive = null;

  before(() => {
    if (fs.existsSync(storePath)) origStore = fs.readFileSync(storePath, "utf8");
    if (fs.existsSync(archivePath)) origArchive = fs.readFileSync(archivePath, "utf8");
  });

  after(() => {
    if (origStore !== null) fs.writeFileSync(storePath, origStore);
    else if (fs.existsSync(storePath)) fs.unlinkSync(storePath);

    if (origArchive !== null) fs.writeFileSync(archivePath, origArchive);
    else if (fs.existsSync(archivePath)) fs.unlinkSync(archivePath);
  });

  it("tracks sent IDs, archives CVEs/explanations/quizzes, and reports stats", () => {
    storage.markCvesSent(["CVE-2026-7777"]);
    assert.equal(storage.getSentCveIds().has("CVE-2026-7777"), true);

    storage.archiveCVEs([{ id: "CVE-2026-7777", severity: "HIGH", score: 8.0 }]);
    storage.archiveExplanation("CVE-2026-7777", "explain", "Test explanation");
    storage.archiveQuiz("CVE-2026-7777", { questions: [{ question: "Q?" }] });

    const recent = storage.getRecentArchivedCVEs(5);
    assert.equal(recent.some((c) => c.id === "CVE-2026-7777"), true);

    const stats = storage.getStorageStats();
    assert.ok(stats.archivedCves >= 1);
    assert.ok(stats.savedExplanations >= 1);
  });
});
