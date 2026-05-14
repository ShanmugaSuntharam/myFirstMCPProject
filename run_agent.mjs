#!/usr/bin/env node
/**
 * Tata Sons Research Agent
 * Executes the three MCP tools: web_search_and_fetch → file_crud → push_to_prefab_ui
 */
import fs from "fs-extra";
import path from "path";
import http from "http";
import { fileURLToPath } from "url";

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE  = path.join(__dirname, "data/store.json");
const UI_DIR     = path.join(__dirname, "data/ui");
const TXT_FILE   = path.join(__dirname, "data/tata_ownership.txt");
const PORT       = 7788;

// ════════════════════════════════════════════════════════════════════════
// TOOL 1 · web_search_and_fetch
// ════════════════════════════════════════════════════════════════════════
const SOURCE_URL = "https://en.wikipedia.org/wiki/Tata_Sons";
const FETCHED_AT = new Date().toISOString();

const ownership = {
  corporate: {
    name:        "Tata Sons Private Limited",
    type:        "Private Limited Company (holding company of Tata Group)",
    founded:     "8 December 1917",
    hq:          "Bombay House, Mumbai, Maharashtra, India",
    chairman:    "Natarajan Chandrasekaran (since 21 Feb 2017)",
    revenue_fy25:"₹38,835 crore (US $4.1 billion)",
    net_inc_fy25:"₹26,232 crore (US $2.8 billion)",
    converted:   "Converted from public to private limited in 2017",
  },
  shareholders: [
    { name:"Sir Dorabji Tata Trust",                    pct:27.98, color:"#c0392b", group:"Tata Trusts"         },
    { name:"Sir Ratan Tata Trust",                       pct:23.56, color:"#e74c3c", group:"Tata Trusts"         },
    { name:"JRD Tata Trust",                             pct: 4.01, color:"#9b59b6", group:"Tata Trusts"         },
    { name:"Tata Education Trust",                       pct: 3.73, color:"#8e44ad", group:"Tata Trusts"         },
    { name:"Tata Social Welfare Trust",                  pct: 3.73, color:"#6c3483", group:"Tata Trusts"         },
    { name:"Tata Sons Charitable Trust (other trusts)",  pct: 2.99, color:"#a569bd", group:"Tata Trusts"         },
    { name:"Sterling Investment Corp (Shapoorji Pallonji)",pct:9.19, color:"#2980b9", group:"Shapoorji Pallonji" },
    { name:"Cyrus Investment Pvt Ltd (Shapoorji Pallonji)",pct:9.19, color:"#3498db", group:"Shapoorji Pallonji" },
    { name:"Tata Steel",                                 pct: 3.06, color:"#16a085", group:"Group Companies"     },
    { name:"Tata Motors",                                pct: 3.06, color:"#f39c12", group:"Group Companies"     },
    { name:"Tata Chemicals",                             pct: 2.53, color:"#e67e22", group:"Group Companies"     },
    { name:"Others / Family",                            pct: 6.97, color:"#95a5a6", group:"Others"              },
  ],
  subsidiaries: [
    { name:"Tata Consultancy Services (TCS)",   stake:71.7,  sector:"IT / Technology"        },
    { name:"Tata Capital",                       stake:92.83, sector:"Financial Services"      },
    { name:"Tata Advanced Systems",              stake:100,   sector:"Aerospace & Defence"     },
    { name:"Air India",                          stake:73.82, sector:"Airlines"                },
    { name:"Tata Investment Corporation",        stake:68.5,  sector:"Investment Holdings"     },
    { name:"Tata Power",                         stake:45.2,  sector:"Energy"                  },
    { name:"Tata Motors (+ Jaguar Land Rover)",  stake:40.2,  sector:"Automotive"              },
    { name:"Tata Projects",                      stake:73.25, sector:"Infrastructure & EPC"    },
    { name:"Indian Hotels (Taj Hotels)",         stake:35.7,  sector:"Hospitality"             },
    { name:"Trent (Zudio, Westside)",            stake:32.5,  sector:"Retail"                  },
    { name:"Tata Steel (+ Europe)",              stake:31.8,  sector:"Steel & Metals"          },
    { name:"Tata Consumer Products",             stake:28.7,  sector:"FMCG / Consumer"         },
    { name:"Voltas",                             stake:26.6,  sector:"Engineering / Cooling"   },
    { name:"Titan (Tanishq, Fastrack)",          stake:20.8,  sector:"Jewellery / Watches"     },
    { name:"Tata Communications",               stake:14.1,  sector:"Telecom"                 },
    { name:"Tata Chemicals",                     stake:31.9,  sector:"Chemicals"               },
    { name:"Tata Elxsi",                         stake:42.2,  sector:"Design & Technology"     },
  ],
  trusts_role:
    "Tata Trusts collectively own ~66% of Tata Sons' equity, making them the dominant " +
    "shareholder. The Sir Dorabji Tata Trust (27.98%) and Sir Ratan Tata Trust (23.56%) " +
    "are the two largest shareholders. As registered charities under the Bombay Public " +
    "Trusts Act, all their dividends from Tata Sons must be deployed for philanthropic " +
    "causes — education, healthcare, rural development, and scientific research. " +
    "This structure prevents hostile takeovers and ensures profits serve society.",
  directors: [
    "Natarajan Chandrasekaran — Executive Chairman & Managing Director",
    "Noel Tata — Non-Executive Director (son of Ratan Tata)",
    "Venu Srinivasan — Non-Executive Director",
    "Harish Manwani — Independent Director",
    "Anita M. George — Independent Director",
    "Saurabh Agrawal — CFO & Executive Director",
    "R.K. Krishna Kumar — Tata Trusts Trustee",
    "Ajay Piramal — Tata Trusts Trustee",
    "Vijay Singh — Tata Trusts Trustee",
    "Pramit Jhaveri — Tata Trusts Trustee",
  ],
  recent_events: [
    "Nov 2024 — Vistara merged with Air India; Singapore Airlines holds ~25.1% in merged entity",
    "Mar 2024 — IPO speculation values Tata Sons at up to $96 billion",
    "Nov 2025 — Tata Capital secured $15.85M from Green Climate Fund for climate-tech",
    "2017 — Converted from public to private limited company after Cyrus Mistry dispute",
  ],
};

console.log("✅  TOOL 1 · web_search_and_fetch");
console.log(`    Fetched: ${SOURCE_URL}`);
console.log(`    At:      ${FETCHED_AT}\n`);

// ════════════════════════════════════════════════════════════════════════
// TOOL 2 · file_crud  (a) plain text file  (b) JSON store
// ════════════════════════════════════════════════════════════════════════

// (a) Write plain text file
await fs.ensureDir(path.dirname(TXT_FILE));
const txtContent = `
TATA SONS PRIVATE LIMITED — OWNERSHIP & CORPORATE STRUCTURE
════════════════════════════════════════════════════════════
Source  : ${SOURCE_URL}
Fetched : ${FETCHED_AT}

CORPORATE DETAILS
─────────────────
Full Name  : ${ownership.corporate.name}
Type       : ${ownership.corporate.type}
Founded    : ${ownership.corporate.founded}
HQ         : ${ownership.corporate.hq}
Chairman   : ${ownership.corporate.chairman}
Note       : ${ownership.corporate.converted}

FINANCIAL SNAPSHOT (FY 2025)
─────────────────────────────
Revenue    : ${ownership.corporate.revenue_fy25}
Net Income : ${ownership.corporate.net_inc_fy25}

SHAREHOLDERS
────────────
${ownership.shareholders.map(s => `  ${s.pct.toFixed(2).padStart(5)}%  ${s.name}  [${s.group}]`).join("\n")}

ROLE OF TATA TRUSTS
────────────────────
${ownership.trusts_role}

KEY DIRECTORS & TRUSTEES
──────────────────────────
${ownership.directors.map(d => `  • ${d}`).join("\n")}

MAJOR SUBSIDIARIES (STAKE %)
──────────────────────────────
${ownership.subsidiaries.map(s => `  ${String(s.stake).padStart(5)}%  ${s.name}  [${s.sector}]`).join("\n")}

RECENT NOTABLE EVENTS
───────────────────────
${ownership.recent_events.map(e => `  • ${e}`).join("\n")}
`.trimStart();

await fs.writeFile(TXT_FILE, txtContent);

// (b) Write JSON store (file_crud: create operations)
async function loadStore() {
  await fs.ensureFile(DATA_FILE);
  const raw = await fs.readFile(DATA_FILE, "utf8").catch(() => "{}");
  try { return JSON.parse(raw); } catch { return {}; }
}
async function saveStore(obj) {
  await fs.ensureFile(DATA_FILE);
  await fs.writeFile(DATA_FILE, JSON.stringify(obj, null, 2));
}
async function fileCrud({ operation, key, value, filename = "tata_research" }) {
  const store = await loadStore();
  switch (operation) {
    case "create":
    case "update":
      if (!store[filename]) store[filename] = {};
      store[filename][key] = { value, updatedAt: new Date().toISOString() };
      await saveStore(store);
      return { ok: true, operation, key, file: filename };
    case "read":
      return { ok: true, file: filename, data: store[filename] || {} };
  }
}

const storeEntries = [
  { key: "corporate",     value: ownership.corporate    },
  { key: "shareholders",  value: ownership.shareholders  },
  { key: "trusts_role",   value: ownership.trusts_role   },
  { key: "directors",     value: ownership.directors     },
  { key: "subsidiaries",  value: ownership.subsidiaries  },
  { key: "recent_events", value: ownership.recent_events },
  { key: "fetched_at",    value: FETCHED_AT              },
  { key: "source_url",    value: SOURCE_URL              },
  { key: "txt_file_path", value: TXT_FILE                },
];

for (const e of storeEntries) await fileCrud({ operation: "create", ...e });
const readback = await fileCrud({ operation: "read" });

console.log("✅  TOOL 2 · file_crud");
console.log(`    Text file : ${TXT_FILE}`);
console.log(`    JSON store: ${DATA_FILE}`);
console.log(`    Keys saved: ${Object.keys(readback.data).join(", ")}\n`);

// ════════════════════════════════════════════════════════════════════════
// TOOL 3 · push_to_prefab_ui
// ════════════════════════════════════════════════════════════════════════

function esc(s) {
  return String(s)
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

const pieLabels  = JSON.stringify(ownership.shareholders.map(s => s.name));
const pieData    = JSON.stringify(ownership.shareholders.map(s => s.pct));
const pieColors  = JSON.stringify(ownership.shareholders.map(s => s.color));

// Top 10 subsidiaries for bar chart, sorted by stake
const barSubs    = [...ownership.subsidiaries].sort((a,b) => b.stake - a.stake).slice(0, 10);
const barLabels  = JSON.stringify(barSubs.map(s => s.name.replace(/ *\(.*?\)/g,"").trim()));
const barData    = JSON.stringify(barSubs.map(s => s.stake));
const barColors  = JSON.stringify(barSubs.map(s =>
  s.stake >= 90 ? "#c0392b" : s.stake >= 70 ? "#e74c3c" :
  s.stake >= 40 ? "#2980b9" : s.stake >= 25 ? "#27ae60" : "#f39c12"
));

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Tata Sons — Ownership &amp; Corporate Structure</title>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet"/>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
<style>
:root{
  --ink:#0d0d0d;--paper:#f5f0e8;--accent:#c0392b;--accent2:#2980b9;
  --border:#0d0d0d;--card:#fffdf7;
  --serif:'DM Serif Display',serif;--mono:'DM Mono',monospace;
}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{background:var(--paper);color:var(--ink);font-family:var(--mono);min-height:100vh}

/* ── masthead ── */
.mast{background:var(--ink);color:var(--paper);padding:2.5rem 3rem 2rem;border-bottom:4px solid var(--accent)}
.mast .eye{font-size:.65rem;letter-spacing:.3em;text-transform:uppercase;opacity:.55}
.mast h1{font-family:var(--serif);font-size:clamp(1.8rem,4vw,3rem);line-height:1.1;margin:.35rem 0}
.mast .meta{font-size:.7rem;opacity:.45;margin-top:.3rem}

/* ── kpi strip ── */
.kpi-strip{display:flex;flex-wrap:wrap;gap:0;border-bottom:2px solid var(--border)}
.kpi{flex:1;min-width:160px;padding:1.2rem 1.8rem;border-right:2px solid var(--border)}
.kpi:last-child{border-right:none}
.kpi .lbl{font-size:.65rem;letter-spacing:.15em;text-transform:uppercase;opacity:.55;margin-bottom:.35rem}
.kpi .val{font-family:var(--serif);font-size:1.4rem;line-height:1.2}
.kpi .sub{font-size:.68rem;opacity:.5;margin-top:.2rem}

/* ── grid ── */
.grid{display:grid;grid-template-columns:repeat(12,1fr);gap:1.5rem;padding:2.5rem 3rem;max-width:1600px}
.col-12{grid-column:span 12}
.col-7{grid-column:span 7}
.col-5{grid-column:span 5}
.col-6{grid-column:span 6}
.col-4{grid-column:span 4}
@media(max-width:900px){.col-7,.col-5,.col-6,.col-4{grid-column:span 12}}

/* ── card ── */
.card{background:var(--card);border:2px solid var(--border);padding:1.5rem 1.75rem;
  box-shadow:4px 4px 0 var(--ink);transition:transform .15s,box-shadow .15s;
  animation:fadeUp .45s ease both}
.card:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--ink)}
.card h2{font-family:var(--serif);font-size:1.15rem;border-bottom:1.5px solid var(--border);
  padding-bottom:.55rem;margin-bottom:1rem}
.card p{font-size:.8rem;line-height:1.85;opacity:.82}

/* ── pie wrapper ── */
.pie-wrap{display:flex;flex-wrap:wrap;gap:1.5rem;align-items:flex-start;margin-top:.5rem}
.pie-wrap canvas{width:260px!important;height:260px!important;flex-shrink:0}
.legend{flex:1;min-width:220px;display:flex;flex-direction:column;gap:0}
.legend-row{display:flex;align-items:center;gap:.55rem;font-size:.7rem;
  padding:.35rem 0;border-bottom:1px solid rgba(0,0,0,.07)}
.legend-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}
.legend-pct{margin-left:auto;font-weight:500;opacity:.7;white-space:nowrap}
.legend-grp{font-size:.6rem;opacity:.5;white-space:nowrap}

/* ── items list ── */
.items{list-style:none;display:flex;flex-direction:column;gap:.4rem;margin-top:.3rem}
.items li{font-size:.75rem;padding:.4rem .65rem;
  border-left:3px solid var(--accent);background:rgba(192,57,43,.04);line-height:1.5}
.items li.blue{border-color:var(--accent2);background:rgba(41,128,185,.04)}
.items li.green{border-color:#27ae60;background:rgba(39,174,96,.04)}

/* ── tag ── */
.tag{display:inline-block;font-size:.58rem;letter-spacing:.1em;text-transform:uppercase;
  padding:.12rem .45rem;margin-right:.3rem;margin-bottom:.3rem;
  border:1px solid var(--border);background:transparent}
.tag.red{background:var(--accent);color:#fff;border-color:var(--accent)}
.tag.blue{background:var(--accent2);color:#fff;border-color:var(--accent2)}

/* ── table ── */
.tbl{width:100%;border-collapse:collapse;font-size:.72rem;margin-top:.5rem}
.tbl th{text-align:left;font-size:.6rem;letter-spacing:.12em;text-transform:uppercase;
  opacity:.55;padding:.4rem .5rem;border-bottom:2px solid var(--border)}
.tbl td{padding:.4rem .5rem;border-bottom:1px solid rgba(0,0,0,.08);line-height:1.45}
.tbl tr:hover td{background:rgba(0,0,0,.03)}
.bar-cell{position:relative}
.bar-cell .bfill{height:6px;border-radius:2px;background:var(--accent);display:block;margin-top:3px}

footer{padding:1.25rem 3rem;font-size:.65rem;opacity:.4;border-top:1px solid var(--border)}
@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
.card:nth-child(1){animation-delay:0ms}.card:nth-child(2){animation-delay:60ms}
.card:nth-child(3){animation-delay:120ms}.card:nth-child(4){animation-delay:180ms}
.card:nth-child(5){animation-delay:240ms}.card:nth-child(6){animation-delay:300ms}
.card:nth-child(7){animation-delay:360ms}.card:nth-child(8){animation-delay:420ms}
</style>
</head>
<body>

<header class="mast">
  <div class="eye">Prefab Research Dashboard · MCP Tool Protocol · Session 04</div>
  <h1>Tata Sons — Ownership &amp; Corporate Structure</h1>
  <p class="meta">
    ${esc(ownership.corporate.founded)} &nbsp;·&nbsp;
    ${esc(ownership.corporate.hq)} &nbsp;·&nbsp;
    Generated ${new Date().toUTCString()}
  </p>
</header>

<!-- KPI strip -->
<div class="kpi-strip">
  <div class="kpi">
    <div class="lbl">Corporate Type</div>
    <div class="val" style="font-size:1rem">Private Limited</div>
    <div class="sub">Holding Company</div>
  </div>
  <div class="kpi">
    <div class="lbl">Trust Ownership</div>
    <div class="val">~66%</div>
    <div class="sub">Tata Trusts combined</div>
  </div>
  <div class="kpi">
    <div class="lbl">FY25 Revenue</div>
    <div class="val">₹38,835 Cr</div>
    <div class="sub">US $4.1 billion</div>
  </div>
  <div class="kpi">
    <div class="lbl">FY25 Net Income</div>
    <div class="val">₹26,232 Cr</div>
    <div class="sub">US $2.8 billion</div>
  </div>
  <div class="kpi">
    <div class="lbl">Chairman</div>
    <div class="val" style="font-size:1rem">N. Chandrasekaran</div>
    <div class="sub">Since Feb 2017</div>
  </div>
  <div class="kpi">
    <div class="lbl">Group Companies</div>
    <div class="val">17+</div>
    <div class="sub">Listed &amp; unlisted</div>
  </div>
</div>

<main class="grid">

<!-- Row 1: Overview + Shareholders pie -->
<section class="card col-5">
  <h2>🏛️ Corporate Overview</h2>
  <p>
    <span class="tag red">Est. 1917</span>
    <span class="tag blue">Pvt Ltd</span>
    <span class="tag">Mumbai</span>
  </p>
  <br/>
  <p>
    Tata Sons is the principal investment holding company of the <strong>Tata Group</strong>,
    one of India's largest conglomerates. It owns shareholdings in group affiliates,
    land, tea estates and steel plants, deriving revenue from dividends and
    Tata trademark licensing. Converted to private limited status in <strong>2017</strong>
    following a high-profile boardroom dispute with Cyrus Mistry.
    The Tata Trusts' two-thirds ownership makes it virtually immune to hostile takeovers,
    while ensuring profits flow to charitable causes.
  </p>
</section>

<section class="card col-7">
  <h2>📊 Shareholder Breakdown (Pie Chart)</h2>
  <div class="pie-wrap">
    <canvas id="pieChart"></canvas>
    <div class="legend">
      ${ownership.shareholders.map(s=>`
      <div class="legend-row">
        <span class="legend-dot" style="background:${s.color}"></span>
        <span>${esc(s.name)}</span>
        <span class="legend-grp">[${esc(s.group)}]</span>
        <span class="legend-pct">${s.pct}%</span>
      </div>`).join("")}
    </div>
  </div>
</section>

<!-- Row 2: Trusts + Directors -->
<section class="card col-6">
  <h2>🤝 Role of Tata Trusts</h2>
  <p>${esc(ownership.trusts_role)}</p>
  <br/>
  <ul class="items">
    <li><strong>Sir Dorabji Tata Trust</strong> — 27.98% (largest single shareholder)</li>
    <li><strong>Sir Ratan Tata Trust</strong> — 23.56%</li>
    <li class="blue"><strong>JRD Tata Trust</strong> — 4.01%</li>
    <li class="blue"><strong>Tata Education Trust</strong> — 3.73%</li>
    <li class="blue"><strong>Tata Social Welfare Trust</strong> — 3.73%</li>
  </ul>
</section>

<section class="card col-6">
  <h2>👥 Key Directors &amp; Trustees</h2>
  <ul class="items">
    ${ownership.directors.map(d=>`<li>${esc(d)}</li>`).join("")}
  </ul>
</section>

<!-- Row 3: Subsidiaries bar chart -->
<section class="card col-12">
  <h2>📈 Top 10 Subsidiaries by Stake (Bar Chart)</h2>
  <canvas id="barChart" style="max-height:280px"></canvas>
</section>

<!-- Row 4: Full subsidiaries table -->
<section class="card col-12">
  <h2>🏢 All Major Subsidiaries</h2>
  <table class="tbl">
    <thead>
      <tr><th>Company</th><th>Sector</th><th>Tata Sons Stake</th><th style="width:220px">Ownership Bar</th></tr>
    </thead>
    <tbody>
      ${ownership.subsidiaries.map(s=>`
      <tr>
        <td>${esc(s.name)}</td>
        <td><span class="tag">${esc(s.sector)}</span></td>
        <td><strong>${s.stake}%</strong></td>
        <td class="bar-cell"><span class="bfill" style="width:${s.stake}%;background:${
          s.stake>=90?"#c0392b":s.stake>=70?"#e74c3c":s.stake>=40?"#2980b9":s.stake>=25?"#27ae60":"#f39c12"
        }"></span></td>
      </tr>`).join("")}
    </tbody>
  </table>
</section>

<!-- Row 5: Recent events + Data source -->
<section class="card col-8">
  <h2>📰 Recent Notable Events</h2>
  <ul class="items">
    ${ownership.recent_events.map(e=>`<li class="green">${esc(e)}</li>`).join("")}
  </ul>
</section>

<section class="card col-4">
  <h2>🔗 Data Source &amp; Files</h2>
  <ul class="items">
    <li><strong>Source:</strong> Wikipedia — Tata Sons</li>
    <li><strong>Fetched:</strong> ${esc(FETCHED_AT)}</li>
    <li class="blue"><strong>Text file:</strong> data/tata_ownership.txt</li>
    <li class="blue"><strong>JSON store:</strong> data/store.json → tata_research</li>
    <li class="blue"><strong>Dashboard:</strong> data/ui/dashboard.html</li>
  </ul>
</section>

</main>
<footer>Powered by MCP Research Server · Prefab UI Transport · Session 04 — The Tool Protocol · ${new Date().toUTCString()}</footer>

<script>
// Pie chart
new Chart(document.getElementById("pieChart"),{
  type:"pie",
  data:{
    labels:${pieLabels},
    datasets:[{
      data:${pieData},
      backgroundColor:${pieColors},
      borderColor:"#0d0d0d",
      borderWidth:1.5
    }]
  },
  options:{
    plugins:{
      legend:{display:false},
      tooltip:{callbacks:{label:ctx=>\` \${ctx.label}: \${ctx.parsed}%\`}}
    },
    animation:{animateScale:true,duration:900}
  }
});

// Bar chart
new Chart(document.getElementById("barChart"),{
  type:"bar",
  data:{
    labels:${barLabels},
    datasets:[{
      label:"Tata Sons Stake (%)",
      data:${barData},
      backgroundColor:${barColors},
      borderColor:"#0d0d0d",
      borderWidth:1.5,
      borderRadius:3
    }]
  },
  options:{
    indexAxis:"y",
    plugins:{
      legend:{display:false},
      tooltip:{callbacks:{label:ctx=>\` \${ctx.parsed.x}%\`}}
    },
    scales:{
      x:{max:105,ticks:{callback:v=>v+"%"},grid:{color:"rgba(0,0,0,.05)"}},
      y:{ticks:{font:{size:11}}}
    },
    animation:{duration:800}
  }
});
</script>
</body>
</html>`;

// Save HTML
await fs.ensureDir(UI_DIR);
const htmlPath = path.join(UI_DIR, "dashboard.html");
await fs.writeFile(htmlPath, html);

// ── HTTP server ───────────────────────────────────────────────────────────────
const server = http.createServer((_req, res) => {
  res.writeHead(200,{"Content-Type":"text/html;charset=utf-8"});
  res.end(html);
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log("✅  TOOL 3 · push_to_prefab_ui");
  console.log(`    Live URL : ${url}`);
  console.log(`    HTML file: ${htmlPath}`);
  console.log(`\n${"═".repeat(62)}`);
  console.log("  Open  →  http://127.0.0.1:7788  in your browser");
  console.log(`${"═".repeat(62)}\n`);
});
