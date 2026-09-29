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

module.exports = {
    escapeHTML
};