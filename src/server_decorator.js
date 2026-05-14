#!/usr/bin/env node

/**
 * MCP Research Server  (fastmcp / decorator-based rewrite)
 * Three tools:
 *   1. web_search_and_fetch  — fetches a URL and extracts readable text
 *   2. file_crud             — create / read / update / delete entries in a local JSON store
 *   3. push_to_prefab_ui     — renders a rich HTML dashboard via Prefab and returns the URL
 *
 * Migration note:
 *   Original used the low-level @modelcontextprotocol/sdk with manual
 *   ListToolsRequestSchema / CallToolRequestSchema handlers.
 *   This version uses fastmcp (https://github.com/punkpeye/fastmcp), which
 *   provides addTool() — the JS/TS equivalent of the @MCP_TOOL decorator —
 *   so each tool's schema and implementation live together.
 *
 * Install deps:
 *   npm install fastmcp node-fetch fs-extra zod
 */

import { FastMCP } from "fastmcp";
import { z } from "zod";
import fetch from "node-fetch";
import fs from "fs-extra";
import path from "path";
import { fileURLToPath } from "url";
import http from "http";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, "../data/store.json");
const UI_DIR = path.join(__dirname, "../data/ui");

// ─── helpers ────────────────────────────────────────────────────────────────

async function loadStore() {
  await fs.ensureFile(DATA_FILE);
  const raw = await fs.readFile(DATA_FILE, "utf8").catch(() => "{}");
  try { return JSON.parse(raw); } catch { return {}; }
}

async function saveStore(obj) {
  await fs.ensureFile(DATA_FILE);
  await fs.writeFile(DATA_FILE, JSON.stringify(obj, null, 2));
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 6000);
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ─── UI-server singleton (used by push_to_prefab_ui) ────────────────────────

let uiServer = null;
let currentHtmlContent = "";

function ensureUiServer(port = 7788) {
  if (uiServer) return port;
  uiServer = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(currentHtmlContent || "<h1>No dashboard yet.</h1>");
  });
  uiServer.listen(port, "127.0.0.1");
  return port;
}

function buildDashboardHtml({ title = "Research Dashboard", sections = [], timestamp }) {
  const sectionsHtml = sections.map(sec => `
    <section class="card">
      <h2 class="card-title">${escHtml(sec.heading ?? "")}</h2>
      ${sec.items
      ? `<ul class="item-list">${sec.items.map(i => `<li>${escHtml(String(i))}</li>`).join("")}</ul>`
      : `<p  class="card-body">${escHtml(String(sec.content ?? ""))}</p>`
    }
    </section>`).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${escHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet"/>
  <style>
    :root {
      --ink: #0d0d0d; --paper: #f5f0e8; --accent: #c0392b;
      --border: #0d0d0d; --card-bg: #fffdf7;
      --mono: 'DM Mono', monospace; --serif: 'DM Serif Display', serif;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: var(--paper); color: var(--ink); font-family: var(--mono); min-height: 100vh; }
    .masthead { background: var(--ink); color: var(--paper); padding: 2.5rem 3rem 2rem; border-bottom: 4px solid var(--accent); }
    .masthead .eyebrow { font-size: .7rem; letter-spacing: .25em; text-transform: uppercase; opacity: .6; }
    .masthead h1 { font-family: var(--serif); font-size: clamp(2rem,5vw,3.5rem); line-height: 1.1; }
    .masthead .meta { font-size: .72rem; opacity: .5; margin-top: .4rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill,minmax(320px,1fr)); gap: 1.5rem; padding: 2.5rem 3rem; max-width: 1400px; }
    .card { background: var(--card-bg); border: 2px solid var(--border); padding: 1.5rem 1.75rem; box-shadow: 4px 4px 0 var(--ink); transition: transform .15s, box-shadow .15s; animation: fadeUp .4s ease both; }
    .card:hover { transform: translate(-2px,-2px); box-shadow: 6px 6px 0 var(--ink); }
    .card-title { font-family: var(--serif); font-size: 1.25rem; border-bottom: 1.5px solid var(--border); padding-bottom: .6rem; margin-bottom: 1rem; }
    .card-body  { font-size: .82rem; line-height: 1.8; opacity: .85; }
    .item-list  { list-style: none; display: flex; flex-direction: column; gap: .5rem; }
    .item-list li { font-size: .8rem; padding: .45rem .7rem; border-left: 3px solid var(--accent); background: rgba(192,57,43,.05); line-height: 1.5; }
    footer { padding: 1.5rem 3rem; font-size: .7rem; opacity: .4; border-top: 1px solid var(--border); }
    @keyframes fadeUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
    ${sections.map((_, i) => `.card:nth-child(${i + 1}){animation-delay:${i * 80}ms}`).join("\n")}
  </style>
</head>
<body>
  <header class="masthead">
    <span class="eyebrow">Prefab Research Dashboard · MCP</span>
    <h1>${escHtml(title)}</h1>
    <p class="meta">Generated ${timestamp || new Date().toUTCString()}</p>
  </header>
  <main class="grid">${sectionsHtml}</main>
  <footer>Powered by MCP Research Server · Prefab UI Transport</footer>
</body>
</html>`;
}

// ─── fastmcp server ──────────────────────────────────────────────────────────

const mcp = new FastMCP({ name: "mcp-research-server", version: "1.0.0" });

// ── @MCP_TOOL 1 · web_search_and_fetch ──────────────────────────────────────

mcp.addTool({
  name: "web_search_and_fetch",
  description:
    "Fetches a URL or performs a Wikipedia search for a query. Returns extracted text content.",

  // Zod schema replaces the hand-written JSON Schema inputSchema block
  parameters: z.object({
    url: z.string().url().optional().describe("Full URL to fetch (optional if query is given)"),
    query: z.string().optional().describe("Search query for Wikipedia (used when url is absent)"),
  }),

  execute: async ({ url, query }) => {
    if (!url && !query) throw new Error("Either 'url' or 'query' must be provided.");

    const targetUrl = url
      || `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=3&format=json`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    let res;
    try {
      res = await fetch(targetUrl, {
        headers: { "User-Agent": "MCPResearchBot/1.0" },
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === "AbortError") throw new Error(`Request timed out after 12s: ${targetUrl}`);
      throw err;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) throw new Error(`HTTP ${res.status} from ${targetUrl}`);

    const contentType = res.headers.get("content-type") || "";
    let content;
    if (contentType.includes("json")) {
      const json = await res.json();
      content = JSON.stringify(json, null, 2).slice(0, 4000);
    } else {
      content = stripHtml(await res.text());
    }

    return JSON.stringify({ url: targetUrl, content, fetchedAt: new Date().toISOString() }, null, 2);
  },
});

// ── @MCP_TOOL 2 · file_crud ──────────────────────────────────────────────────

mcp.addTool({
  name: "file_crud",
  description:
    "Create, read, update, or delete key-value entries in a persistent local JSON file.",

  parameters: z.object({
    operation: z.enum(["create", "read", "update", "delete"]),
    key: z.string().optional().describe("Entry key"),
    value: z.any().optional().describe("Value to store (any JSON-serialisable type)"),
    filename: z.string().optional().describe("Logical file/namespace (default: 'default')"),
  }),

  execute: async ({ operation, key, value, filename }) => {
    const store = await loadStore();
    const targetFile = filename ?? "default";
    let result;

    switch (operation) {
      case "create":
      case "update": {
        if (!key) throw new Error("'key' is required for create/update");
        if (!store[targetFile]) store[targetFile] = {};
        store[targetFile][key] = { value, updatedAt: new Date().toISOString() };
        await saveStore(store);
        result = { ok: true, operation, key, file: targetFile };
        break;
      }
      case "read": {
        const fileData = store[targetFile] ?? {};
        result = key
          ? { ok: true, key, data: fileData[key] ?? null, file: targetFile }
          : { ok: true, file: targetFile, data: fileData };
        break;
      }
      case "delete": {
        if (!key) throw new Error("'key' is required for delete");
        if (store[targetFile]) delete store[targetFile][key];
        await saveStore(store);
        result = { ok: true, operation: "delete", key, file: targetFile };
        break;
      }
    }

    return JSON.stringify(result, null, 2);
  },
});

// ── @MCP_TOOL 3 · push_to_prefab_ui ─────────────────────────────────────────

const SectionSchema = z.object({
  heading: z.string().optional(),
  content: z.string().optional().describe("Prose content for this card"),
  items: z.array(z.string()).optional().describe("Bullet-list items"),
});

mcp.addTool({
  name: "push_to_prefab_ui",
  description:
    "Renders a structured dashboard as a beautiful HTML page via Prefab UI. Returns a local URL to open in a browser.",

  parameters: z.object({
    title: z.string().describe("Dashboard headline"),
    sections: z.array(SectionSchema).min(1),
    open_browser: z.boolean().optional().describe("Hint to open the URL automatically"),
  }),

  execute: async ({ title, sections, open_browser }) => {
    const html = buildDashboardHtml({ title, sections, timestamp: new Date().toUTCString() });
    currentHtmlContent = html;

    await fs.ensureDir(UI_DIR);
    const htmlPath = path.join(UI_DIR, "dashboard.html");
    await fs.writeFile(htmlPath, html);

    const port = ensureUiServer(7788);
    const liveUrl = `http://127.0.0.1:${port}`;
    const fileUrl = `file://${htmlPath}`;

    return JSON.stringify({
      ok: true,
      liveUrl,
      fileUrl,
      htmlPath,
      message: `Dashboard is live at ${liveUrl}  (also saved to ${htmlPath})`,
      openBrowser: open_browser ?? false,
    }, null, 2);
  },
});

// ─── start ───────────────────────────────────────────────────────────────────

await mcp.start({ transportType: "stdio" });
console.error("MCP Research Server running on stdio.");