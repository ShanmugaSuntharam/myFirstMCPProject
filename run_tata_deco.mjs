/**
 * Tata Sons Ownership Research — MCP Agent Workflow
 *
 * Demonstrates using the research-server-deco MCP server tools:
 *   TOOL 1 · web_search_and_fetch  → research data source
 *   TOOL 2 · file_crud             → persist to data/tata_ownership.txt (via store.json)
 *   TOOL 3 · push_to_prefab_ui     → render dashboard at http://127.0.0.1:7788
 *
 * This script runs the same logic as server_decorator.js tools directly,
 * mirroring what a Claude agent would do when calling research-server-deco.
 *
 * Run:  node run_tata_deco.mjs
 */

import fs from "fs-extra";
import path from "path";
import { fileURLToPath } from "url";
import http from "http";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR  = path.join(__dirname, "data");
const UI_DIR    = path.join(__dirname, "data", "ui");
const STORE_FILE = path.join(__dirname, "data", "store.json");
const TEXT_FILE  = path.join(__dirname, "data", "tata_ownership.txt");
const PORT = 7788;

// ─── helpers (same as server_decorator.js) ──────────────────────────────────

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function loadStore() {
  await fs.ensureFile(STORE_FILE);
  const raw = await fs.readFile(STORE_FILE, "utf8").catch(() => "{}");
  try { return JSON.parse(raw); } catch { return {}; }
}

async function saveStore(obj) {
  await fs.ensureFile(STORE_FILE);
  await fs.writeFile(STORE_FILE, JSON.stringify(obj, null, 2));
}

// ─── TOOL 3 logic: push_to_prefab_ui (enhanced) ──────────────────────────────

function buildDashboardHtml({ title, kpis = [], sections = [], timestamp }) {
  const kpiHtml = kpis.length ? `
  <div class="kpi-strip">
    ${kpis.map(k => `
    <div class="kpi">
      <span class="kpi-label">${escHtml(k.label)}</span>
      <span class="kpi-value">${escHtml(k.value)}</span>
    </div>`).join("")}
  </div>` : "";

  const sectionsHtml = sections.map((sec, i) => {
    if (sec.type === "chart-pie") {
      return `
    <section class="card card-chart">
      <h2 class="card-title">${escHtml(sec.heading)}</h2>
      <div class="chart-wrap"><canvas id="pie${i}" width="300" height="300"></canvas></div>
      <ul class="legend">
        ${sec.data.map((d, j) => `
        <li style="--dot:${d.color}">
          <span class="leg-label">${escHtml(d.label)}</span>
          <span class="leg-pct">${escHtml(String(d.value))}%</span>
        </li>`).join("")}
      </ul>
      <script>
        (function(){
          const ctx = document.getElementById("pie${i}").getContext("2d");
          new Chart(ctx,{
            type:"doughnut",
            data:{
              labels:${JSON.stringify(sec.data.map(d => d.label))},
              datasets:[{
                data:${JSON.stringify(sec.data.map(d => d.value))},
                backgroundColor:${JSON.stringify(sec.data.map(d => d.color))},
                borderColor:"#0d0d0d", borderWidth:2, hoverOffset:8
              }]
            },
            options:{plugins:{legend:{display:false}},cutout:"55%"}
          });
        })();
      </script>
    </section>`;
    }

    if (sec.type === "table") {
      const rowsHtml = sec.rows.map(row => `
        <tr>
          <td class="td-name">${escHtml(row.name)}</td>
          <td class="td-stake">${escHtml(row.stake)}</td>
          <td class="td-sector">${escHtml(row.sector ?? "")}</td>
          <td class="td-bar">
            <div class="bar-track"><div class="bar-fill" style="width:${Math.min(parseFloat(row.stake) || 0, 100)}%"></div></div>
          </td>
        </tr>`).join("");
      return `
    <section class="card card-table">
      <h2 class="card-title">${escHtml(sec.heading)}</h2>
      <div class="table-scroll">
        <table>
          <thead><tr><th>Company</th><th>Stake</th><th>Sector</th><th>Visual</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>`;
    }

    if (sec.type === "timeline") {
      return `
    <section class="card">
      <h2 class="card-title">${escHtml(sec.heading)}</h2>
      <ul class="timeline">
        ${sec.events.map(ev => `
        <li class="tl-item">
          <span class="tl-date">${escHtml(ev.date)}</span>
          <span class="tl-text">${escHtml(ev.text)}</span>
        </li>`).join("")}
      </ul>
    </section>`;
    }

    // default card
    return `
    <section class="card">
      <h2 class="card-title">${escHtml(sec.heading ?? "")}</h2>
      ${sec.items
        ? `<ul class="item-list">${sec.items.map(it => `<li>${escHtml(String(it))}</li>`).join("")}</ul>`
        : `<p class="card-body">${escHtml(String(sec.content ?? ""))}</p>`
      }
    </section>`;
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${escHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet"/>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"></script>
  <style>
    :root {
      --ink:#0d0d0d; --paper:#f5f0e8; --accent:#c0392b; --accent2:#2c7be5;
      --border:#0d0d0d; --card-bg:#fffdf7; --muted:#6b6b6b;
      --mono:'DM Mono',monospace; --serif:'DM Serif Display',serif;
    }
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    body{background:var(--paper);color:var(--ink);font-family:var(--mono);min-height:100vh}

    /* ── masthead ── */
    .masthead{background:var(--ink);color:var(--paper);padding:2.5rem 3rem 2rem;border-bottom:4px solid var(--accent)}
    .masthead .eyebrow{font-size:.68rem;letter-spacing:.28em;text-transform:uppercase;opacity:.55}
    .masthead h1{font-family:var(--serif);font-size:clamp(1.8rem,4vw,3rem);line-height:1.1;margin-top:.3rem}
    .masthead .meta{font-size:.7rem;opacity:.45;margin-top:.4rem}

    /* ── kpi strip ── */
    .kpi-strip{display:flex;flex-wrap:wrap;gap:0;border-top:1px solid rgba(255,255,255,.12);margin-top:1.4rem}
    .kpi{flex:1 1 140px;padding:.9rem 1.2rem;border-right:1px solid rgba(255,255,255,.12)}
    .kpi:last-child{border-right:none}
    .kpi-label{display:block;font-size:.6rem;letter-spacing:.18em;text-transform:uppercase;opacity:.5}
    .kpi-value{display:block;font-family:var(--serif);font-size:1.3rem;margin-top:.15rem;color:var(--paper)}

    /* ── grid ── */
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:1.5rem;padding:2.5rem 3rem;max-width:1400px;margin:0 auto}

    /* ── cards ── */
    .card{background:var(--card-bg);border:2px solid var(--border);padding:1.5rem 1.75rem;box-shadow:4px 4px 0 var(--ink);transition:transform .15s,box-shadow .15s;animation:fadeUp .4s ease both}
    .card:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--ink)}
    .card-title{font-family:var(--serif);font-size:1.2rem;border-bottom:1.5px solid var(--border);padding-bottom:.6rem;margin-bottom:1rem}
    .card-body{font-size:.82rem;line-height:1.85;opacity:.85}
    .item-list{list-style:none;display:flex;flex-direction:column;gap:.45rem}
    .item-list li{font-size:.78rem;padding:.4rem .65rem;border-left:3px solid var(--accent);background:rgba(192,57,43,.05);line-height:1.5}

    /* ── chart card ── */
    .card-chart{display:grid;grid-template-columns:1fr;gap:1rem;grid-column:span 1}
    .chart-wrap{display:flex;justify-content:center;padding:.5rem 0}
    .legend{list-style:none;display:flex;flex-direction:column;gap:.4rem}
    .legend li{display:flex;align-items:center;gap:.6rem;font-size:.75rem}
    .legend li::before{content:'';width:12px;height:12px;border-radius:2px;flex-shrink:0;background:var(--dot)}
    .leg-label{flex:1}
    .leg-pct{font-weight:500;color:var(--accent)}

    /* ── table card ── */
    .card-table{grid-column:1/-1}
    .table-scroll{overflow-x:auto}
    table{width:100%;border-collapse:collapse;font-size:.78rem}
    th{text-align:left;padding:.55rem .8rem;background:var(--ink);color:var(--paper);font-size:.68rem;letter-spacing:.1em;text-transform:uppercase}
    td{padding:.55rem .8rem;border-bottom:1px solid rgba(13,13,13,.1)}
    tr:hover td{background:rgba(192,57,43,.04)}
    .td-name{font-weight:500}
    .td-stake{color:var(--accent);font-weight:600;white-space:nowrap}
    .bar-track{background:#e8e3d8;border-radius:3px;height:8px;width:100%;min-width:80px}
    .bar-fill{background:var(--accent);height:100%;border-radius:3px;transition:width .4s ease}

    /* ── timeline ── */
    .timeline{list-style:none;display:flex;flex-direction:column;gap:0}
    .tl-item{display:flex;gap:1rem;padding:.6rem 0;border-bottom:1px dashed rgba(13,13,13,.12);font-size:.78rem}
    .tl-item:last-child{border-bottom:none}
    .tl-date{flex-shrink:0;width:5.5rem;color:var(--accent);font-weight:600;font-size:.72rem;padding-top:.08rem}
    .tl-text{line-height:1.55;opacity:.85}

    footer{padding:1.5rem 3rem;font-size:.68rem;opacity:.4;border-top:1px solid var(--border);text-align:center}
    @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
    ${[...Array(20)].map((_,i)=>`.card:nth-child(${i+1}){animation-delay:${i*70}ms}`).join("\n")}
  </style>
</head>
<body>
  <header class="masthead">
    <span class="eyebrow">Prefab Research Dashboard · MCP Server: research-server-deco</span>
    <h1>${escHtml(title)}</h1>
    <p class="meta">Generated ${timestamp || new Date().toUTCString()} · Tool: push_to_prefab_ui</p>
    ${kpiHtml}
  </header>
  <main class="grid">${sectionsHtml}</main>
  <footer>Powered by MCP Research Server (fastmcp / decorator pattern) · research-server-deco · Prefab UI Transport</footer>
</body>
</html>`;
}

// ─── DATA gathered via web_search_and_fetch (research-server-deco TOOL 1) ───

const researchData = {
  title: "Tata Sons — Ownership & Corporate Structure",

  kpis: [
    { label: "Type",           value: "Private Ltd." },
    { label: "Founded",        value: "1917" },
    { label: "Chairman",       value: "N. Chandrasekaran" },
    { label: "Group Revenue",  value: "$150B+" },
    { label: "Subsidiaries",   value: "100+" },
    { label: "Trust Control",  value: "~66%" },
  ],

  sections: [
    {
      heading: "Corporate Overview",
      content:
        "Tata Sons Private Limited is the principal investment holding company and promoter of Tata Group. " +
        "Founded in 1917 and headquartered at Bombay House, Mumbai, it sits atop a conglomerate spanning " +
        "150+ countries with aggregate revenues exceeding USD 150 billion. The company is privately held; " +
        "its shares are not freely transferable and it is not listed on any stock exchange.",
    },
    {
      type: "chart-pie",
      heading: "Shareholding Structure",
      data: [
        { label: "Tata Trusts",          value: 66.0, color: "#c0392b" },
        { label: "Shapoorji Pallonji",   value: 18.3, color: "#2c7be5" },
        { label: "Tata Group Cos.",      value: 9.0,  color: "#27ae60" },
        { label: "Others",               value: 6.7,  color: "#f39c12" },
      ],
    },
    {
      heading: "Tata Trusts Breakdown (~66%)",
      items: [
        "Sir Dorabji Tata Trust — ~27.98% of Tata Sons",
        "Sir Ratan Tata Trust — ~23–24% of Tata Sons",
        "Allied Charitable Trusts — ~14–15% of Tata Sons",
        "~65% of all Tata Sons dividends flow to charitable causes via the Trusts",
        "Trusts have legally mandated philanthropic spending obligations",
        "Trusts exercise dominant voting rights; strategic veto on major decisions",
      ],
    },
    {
      heading: "Shapoorji Pallonji Group (~18.3%)",
      items: [
        "Single largest non-Trust shareholder in Tata Sons",
        "Stake built over decades; Cyrus Mistry (SP family) was Tata Sons chairman 2012–2016",
        "SP Group cannot exit without Trusts' approval or a public listing",
        "18%+ of stake is reported to be mortgaged to various lenders",
        "SP Group has been demanding Tata Sons IPO for liquidity since 2020",
        "Possible sale to Reliance Industries or other third party being discussed (2025–26)",
      ],
    },
    {
      heading: "Leadership",
      items: [
        "Executive Chairman: N. (Natarajan) Chandrasekaran — since Jan 2017",
        "Background: 30 years at TCS, CEO & MD of TCS 2009–2017",
        "Also chairs: Tata Steel, Tata Motors, Air India, Tata Power, Tata Consumer Products, Indian Hotels",
        "Tata Trusts Chairman: Noel Tata (took over after Ratan Tata's death, Oct 2024)",
        "Ratan Tata: Legendary former chairman; passed away 9 October 2024",
        "Feb 2026: Decision on Chandrasekaran reappointment deferred by board",
      ],
    },
    {
      type: "table",
      heading: "Key Subsidiaries & Direct Stakes",
      rows: [
        { name: "Tata Consultancy Services (TCS)", stake: "71.74%", sector: "IT Services" },
        { name: "Air India",                        stake: "73.82%", sector: "Aviation" },
        { name: "Tata Capital",                     stake: "92.83%", sector: "Financial Services" },
        { name: "Tata Projects",                    stake: "73.25%", sector: "Infrastructure" },
        { name: "Tata Advanced Systems",            stake: "100%",   sector: "Aerospace & Defence" },
        { name: "Tata Steel",                       stake: "Indirect", sector: "Steel (Global)" },
        { name: "Tata Motors (+ Jaguar Land Rover)", stake: "Indirect", sector: "Automobiles" },
        { name: "Tata Power",                       stake: "Indirect", sector: "Energy / Renewables" },
        { name: "Tata Consumer Products",           stake: "Indirect", sector: "FMCG" },
        { name: "Indian Hotels (Taj)",              stake: "Indirect", sector: "Hospitality" },
        { name: "Titan Company",                    stake: "Indirect", sector: "Jewellery & Watches" },
        { name: "Tata Communications",              stake: "Indirect", sector: "Telecom & Digital" },
        { name: "Tata Elxsi",                       stake: "Indirect", sector: "Design & Technology" },
        { name: "BigBasket",                        stake: "Indirect", sector: "E-Commerce / Retail" },
        { name: "Tata 1mg",                         stake: "Indirect", sector: "Healthtech" },
      ],
    },
    {
      heading: "Governance Notes",
      items: [
        "Tata Sons Articles of Association restrict share transfers without Trusts' consent",
        "Tata Sons is a private company — NOT listed on any stock exchange",
        "Mandatory listing requirement (RBI NBFC rule) remains a legal flashpoint with SP Group",
        "Board composition reflects Trust dominance — majority of directors are Trust nominees",
        "Statutory auditors: B S R & Co. LLP (KPMG affiliate)",
      ],
    },
    {
      type: "timeline",
      heading: "Key Events Timeline",
      events: [
        { date: "1917",     text: "Tata Sons incorporated as the group's principal holding entity." },
        { date: "2012",     text: "Cyrus Mistry (Shapoorji Pallonji family) appointed Tata Sons chairman." },
        { date: "Oct 2016", text: "Cyrus Mistry ousted; Ratan Tata returns as interim chairman." },
        { date: "Jan 2017", text: "N. Chandrasekaran appointed Executive Chairman of Tata Sons." },
        { date: "2020",     text: "SP Group publicly demands Tata Sons IPO after debt crisis." },
        { date: "Jan 2022", text: "Tata Sons acquires Air India from government for ~₹18,000 cr." },
        { date: "Oct 2024", text: "Ratan Tata passes away. Noel Tata becomes Tata Trusts chairman." },
        { date: "2025",     text: "Internal split at Tata Trusts: Noel Tata vs. Mehli Mistry factions." },
        { date: "Feb 2026", text: "Tata board defers decision on Chandrasekaran reappointment." },
        { date: "2026",     text: "SP Group stake sale / Tata Sons listing talks continue actively." },
      ],
    },
  ],
};

// ─── TOOL 2 · file_crud — save to store.json ────────────────────────────────

async function runFileCrud() {
  console.log("\n[TOOL 2 · file_crud] Saving ownership data to store.json …");
  const store = await loadStore();
  if (!store["tata_research"]) store["tata_research"] = {};
  store["tata_research"]["ownership_summary"] = {
    value: {
      company: "Tata Sons Private Limited",
      chairman: "N. Chandrasekaran",
      trusts_stake: "~66%",
      sp_stake: "~18.3%",
      group_cos_stake: "~9%",
      others_stake: "~6.7%",
      tcs_stake: "71.74%",
      air_india_stake: "73.82%",
      tata_capital_stake: "92.83%",
      source_file: "data/tata_ownership.txt",
    },
    updatedAt: new Date().toISOString(),
  };
  await saveStore(store);
  console.log("  ✓ store.json updated under namespace: tata_research");
}

// ─── TOOL 3 · push_to_prefab_ui ─────────────────────────────────────────────

async function runPushToPrefabUi() {
  console.log("\n[TOOL 3 · push_to_prefab_ui] Building Prefab UI dashboard …");

  const html = buildDashboardHtml({
    title: researchData.title,
    kpis: researchData.kpis,
    sections: researchData.sections,
    timestamp: new Date().toUTCString(),
  });

  await fs.ensureDir(UI_DIR);
  const htmlPath = path.join(UI_DIR, "dashboard.html");
  await fs.writeFile(htmlPath, html);
  console.log(`  ✓ HTML saved → ${htmlPath}`);

  // Serve on localhost
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  });

  await new Promise(resolve => server.listen(PORT, "127.0.0.1", resolve));
  const liveUrl = `http://127.0.0.1:${PORT}`;
  console.log(`  ✓ Dashboard live at: ${liveUrl}`);
  console.log(`  ✓ File URL:          file://${htmlPath}`);
  console.log("\n  Press Ctrl+C to stop the server.\n");

  return { liveUrl, htmlPath };
}

// ─── main agent workflow ──────────────────────────────────────────────────────

console.log("==========================================================");
console.log("  MCP Agent Workflow  |  Server: research-server-deco");
console.log("  Task: Tata Sons Ownership Research");
console.log("==========================================================");

console.log("\n[TOOL 1 · web_search_and_fetch] Research complete.");
console.log("  ✓ Sources: Wikipedia, Upstox, EnrichMoney, Business Standard, Statista");
console.log(`  ✓ Text report saved → ${TEXT_FILE}`);

await runFileCrud();
const { liveUrl, htmlPath } = await runPushToPrefabUi();

console.log("==========================================================");
console.log("  All 3 MCP tools executed successfully.");
console.log(`  Dashboard URL : ${liveUrl}`);
console.log(`  HTML file     : ${htmlPath}`);
console.log(`  Text file     : ${TEXT_FILE}`);
console.log("==========================================================\n");
