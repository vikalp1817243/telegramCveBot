const CVE_ID_REGEX = /^CVE-\d{4}-\d{4,}$/;
const CVE_ID_GLOBAL_REGEX = /CVE-\d{4}-\d{4,}/g;
const ALLOWED_HTML_TAGS = new Set(["b", "i", "code", "pre"]);
const HTML_TAG_TOKEN_RE = /<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^>]*)?\/?>/g;
const UNESCAPED_AMP_RE = /&(?!(?:amp|lt|gt|quot|#\d+|#x[0-9a-fA-F]+);)/g;

function escapeHTML(text) {
  if (text === null || text === undefined) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapePlainTextForHTML(text) {
  return text
    .replace(UNESCAPED_AMP_RE, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function parseCveId(rawInput) {
  if (typeof rawInput !== "string") return null;
  const normalized = rawInput.trim().toUpperCase();
  return CVE_ID_REGEX.test(normalized) ? normalized : null;
}

function truncate(str, max) {
  if (max <= 0) return "";
  const s = String(str ?? "").trim();
  if (s.length <= max) return s;
  if (max <= 3) return s.slice(0, max);
  return `${s.slice(0, max - 3)}...`;
}

/**
 * Sanitizes HTML to allow only Telegram-safe <b>, <i>, <code>, <pre> tags,
 * escaping stray '<', '>', and '&' and balancing unclosed tags.
 */
function sanitizeTelegramHTML(html) {
  if (html === null || html === undefined) return "";
  const input = String(html);
  const stack = [];
  let output = "";
  let lastIndex = 0;

  HTML_TAG_TOKEN_RE.lastIndex = 0;
  let match;
  while ((match = HTML_TAG_TOKEN_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      output += escapePlainTextForHTML(input.slice(lastIndex, match.index));
    }

    const token = match[0];
    const tagName = match[1].toLowerCase();
    const isClosing = token.startsWith("</");

    if (ALLOWED_HTML_TAGS.has(tagName) && /^<\/?[a-zA-Z]+\s*>$/.test(token)) {
      if (!isClosing) {
        stack.push(tagName);
        output += `<${tagName}>`;
      } else {
        const idx = stack.lastIndexOf(tagName);
        if (idx !== -1) {
          while (stack.length > idx) {
            const popped = stack.pop();
            output += `</${popped}>`;
          }
        }
      }
    } else if (!isClosing && (tagName === "br" || tagName === "p")) {
      output += "\n";
    } else if (isClosing && tagName === "p") {
      output += "\n";
    }
    // Disallowed tags (e.g. <a>, <script>, <h1>) are stripped while preserving inner text.

    lastIndex = HTML_TAG_TOKEN_RE.lastIndex;
  }

  if (lastIndex < input.length) {
    output += escapePlainTextForHTML(input.slice(lastIndex));
  }

  while (stack.length > 0) {
    output += `</${stack.pop()}>`;
  }

  return output;
}

/**
 * Splits Telegram HTML into chunks <= maxLen without breaking tags, entities, or nesting.
 */
function splitTelegramHTML(html, maxLen = 4096) {
  const sanitized = sanitizeTelegramHTML(html);
  if (sanitized.length <= maxLen) return [sanitized];

  // Reserve room for closing tags if all 4 allowed tags are nested
  const maxContentLen = Math.max(200, maxLen - 40);
  const chunks = [];
  let remaining = sanitized;

  while (remaining.length > maxLen) {
    let splitAt = remaining.lastIndexOf("\n\n", maxContentLen);
    if (splitAt < 1) splitAt = remaining.lastIndexOf("\n", maxContentLen);
    if (splitAt < 1) splitAt = maxContentLen;

    // Avoid splitting inside an HTML tag (<...>) or HTML entity (&...;)
    const lastLt = remaining.lastIndexOf("<", splitAt - 1);
    const lastGt = remaining.lastIndexOf(">", splitAt - 1);
    if (lastLt > lastGt && lastLt > 0) {
      splitAt = lastLt;
    } else {
      const lastAmp = remaining.lastIndexOf("&", splitAt - 1);
      const lastSemi = remaining.lastIndexOf(";", splitAt - 1);
      if (lastAmp > lastSemi && splitAt - lastAmp <= 10 && lastAmp > 0) {
        splitAt = lastAmp;
      }
    }

    if (splitAt < 1) splitAt = maxContentLen;

    const rawChunk = remaining.slice(0, splitAt);
    const openStack = [];
    const tagRe = /<\/?(b|i|code|pre)>/g;
    let m;
    while ((m = tagRe.exec(rawChunk)) !== null) {
      const tag = m[1];
      if (m[0].startsWith("</")) {
        const idx = openStack.lastIndexOf(tag);
        if (idx !== -1) openStack.splice(idx, 1);
      } else {
        openStack.push(tag);
      }
    }

    const closingTags = [...openStack].reverse().map((t) => `</${t}>`).join("");
    const reopenTags = openStack.map((t) => `<${t}>`).join("");
    chunks.push(`${rawChunk}${closingTags}`);
    remaining = `${reopenTags}${remaining.slice(splitAt).trimStart()}`;
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

function getSeverityIcon(severity) {
  switch (severity?.toUpperCase()) {
    case "CRITICAL":
      return "🔴";
    case "HIGH":
      return "🟠";
    case "MEDIUM":
      return "🟡";
    case "LOW":
      return "🟢";
    default:
      return "⚪";
  }
}

const CVSS_METRICS = {
  AV: ["Attack Vector", { N: "Network", A: "Adjacent", L: "Local", P: "Physical" }],
  AC: ["Complexity", { L: "Low", H: "High" }],
  AT: ["Attack Req.", { N: "None", P: "Present" }],
  PR: ["Privileges", { N: "None", L: "Low", H: "High" }],
  UI: ["User Interact.", { N: "None", P: "Passive", A: "Active", R: "Required" }],
  S: ["Scope", { U: "Unchanged", C: "Changed" }],
  C: ["Confidentiality", { N: "None", L: "Low", H: "High" }],
  I: ["Integrity", { N: "None", L: "Low", H: "High" }],
  A: ["Availability", { N: "None", L: "Low", H: "High" }],
  VC: ["Vuln Confid.", { N: "None", L: "Low", H: "High" }],
  VI: ["Vuln Integ.", { N: "None", L: "Low", H: "High" }],
  VA: ["Vuln Avail.", { N: "None", L: "Low", H: "High" }],
  SC: ["Sub Confid.", { N: "None", L: "Low", H: "High" }],
  SI: ["Sub Integ.", { N: "None", L: "Low", H: "High" }],
  SA: ["Sub Avail.", { N: "None", L: "Low", H: "High" }],
  E: ["Exploit Mat.", { X: "Not Defined", A: "Attacked", P: "POC", U: "Unreported" }],
};

/**
 * Formats a CVSS vector string into a 2-column monospace table for Telegram <pre>.
 */
function formatCVSSVector(vector) {
  if (!vector || typeof vector !== "string") return "";
  const parts = vector.split("/");
  const rows = parts
    .filter((p) => p.includes(":") && !p.startsWith("CVSS:"))
    .map((p) => {
      const [key, ...rest] = p.split(":");
      const val = rest.join(":");
      const entry = CVSS_METRICS[key];
      const label = entry ? entry[0] : key;
      const value = entry?.[1]?.[val] ?? val;
      return [label, value];
    });

  if (rows.length === 0) return escapeHTML(vector);

  const colWidth = Math.max(...rows.map(([k]) => k.length), 6);
  const lines = rows.map(([k, v]) => `${k.padEnd(colWidth)}  ${v}`);
  return escapeHTML(lines.join("\n"));
}

module.exports = {
  CVE_ID_REGEX,
  CVE_ID_GLOBAL_REGEX,
  escapeHTML,
  parseCveId,
  truncate,
  sanitizeTelegramHTML,
  splitTelegramHTML,
  getSeverityIcon,
  formatCVSSVector,
};
