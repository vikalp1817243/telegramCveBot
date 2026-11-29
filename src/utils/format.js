// function formatCVEList(cves){
//     let text="Today's Latest CVEs\n\n";
//     cves.forEach((cve,i)=>{
//         text+=`${i + 1}. ${cve.id}\n`;
//         text+=`Severity: ${cve.score}\n`;
//         text+=`CVSS: ${cve.score}\n`
//         text+=`${cve.description.substring(0,120)}...\n\n`
//     });
//     return text;
// }
// module.exports={formatCVEList};

function escapeHTML(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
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
    S:  ["Scope", { U: "Unchanged", C: "Changed" }],
    C:  ["Confidentiality", { N: "None", L: "Low", H: "High" }],
    I:  ["Integrity", { N: "None", L: "Low", H: "High" }],
    A:  ["Availability", { N: "None", L: "Low", H: "High" }],
    VC: ["Vuln Confid.", { N: "None", L: "Low", H: "High" }],
    VI: ["Vuln Integ.", { N: "None", L: "Low", H: "High" }],
    VA: ["Vuln Avail.", { N: "None", L: "Low", H: "High" }],
    SC: ["Sub Confid.", { N: "None", L: "Low", H: "High" }],
    SI: ["Sub Integ.", { N: "None", L: "Low", H: "High" }],
    SA: ["Sub Avail.", { N: "None", L: "Low", H: "High" }],
    E:  ["Exploit Mat.", { X: "Not Defined", A: "Attacked", P: "POC", U: "Unreported" }],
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
            const [key, val] = p.split(":");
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
    escapeHTML,
    getSeverityIcon,
    formatCVSSVector
};