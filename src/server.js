#!/usr/bin/env node

/**
 * MCP Research Server
 * Three tools:
 *   1. web_search_and_fetch  — fetches a URL and extracts readable text
 *   2. file_crud             — create / read / update / delete entries in a local JSON store
 *   3. push_to_prefab_ui     — renders a rich HTML dashboard via Prefab and returns the URL
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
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
  try {
    await fs.ensureFile(DATA_FILE);
    await fs.writeFile(DATA_FILE, JSON.stringify(obj, null, 2));
  } catch (err) {
    throw new Error(`Failed to save store: ${err.message}`);
  }
}

/** Very lightweight HTML-text stripper */
function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 6000);
}

// ─── tool: 1 · web_search_and_fetch ─────────────────────────────────────────

async function webFetch({ url, query }) {
  if (!url && !query) throw new Error("Either 'url' or 'query' must be provided.");

  const targetUrl = url
    || `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=3&format=json`;

  // FIX: node-fetch v3+ dropped the 'timeout' option — use AbortController instead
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
  let result;

  if (contentType.includes("json")) {
    const json = await res.json();
    result = JSON.stringify(json, null, 2).slice(0, 4000);
  } else {
    const html = await res.text();
    result = stripHtml(html);
  }

  return { url: targetUrl, content: result, fetchedAt: new Date().toISOString() };
}

// ─── tool: 2 · file_crud ────────────────────────────────────────────────────

async function fileCrud({ operation, key, value, filename }) {
  if (!operation) throw new Error("'operation' is required.");

  const store = await loadStore();
  const targetFile = filename || "default";

  switch (operation.toLowerCase()) {
    case "create":
    case "update": {
      if (!key) throw new Error("'key' is required for create/update");
      if (!store[targetFile]) store[targetFile] = {};
      store[targetFile][key] = { value, updatedAt: new Date().toISOString() };
      await saveStore(store);
      return { ok: true, operation, key, file: targetFile };
    }
    case "read": {
      const fileData = store[targetFile] || {};
      if (key) return { ok: true, key, data: fileData[key] || null, file: targetFile };
      return { ok: true, file: targetFile, data: fileData };
    }
    case "delete": {
      if (!key) throw new Error("'key' is required for delete");
      if (store[targetFile]) delete store[targetFile][key];
      await saveStore(store);
      return { ok: true, operation: "delete", key, file: targetFile };
    }
    default:
      throw new Error(`Unknown operation: "${operation}". Use create | read | update | delete`);
  }
}

// ─── tool: 3 · push_to_prefab_ui ────────────────────────────────────────────

let uiServer = null;
let currentHtmlContent = "";

function buildDashboardHtml(payload) {
  const { title = "Research Dashboard", sections = [], timestamp } = payload;

  const sectionsHtml = sections.map(sec => `
    <section class="card">
      <h2 class="card-title">${escHtml(sec.heading || "")}</h2>
      ${sec.items
      ? `<ul class="item-list">${sec.items.map(i => `<li>${escHtml(String(i))}</li>`).join("")}</ul>`
      : `<p class="card-body">${escHtml(String(sec.content || ""))}</p>`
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
      --ink: #0d0d0d;
      --paper: #f5f0e8;
      --accent: #c0392b;
      --accent2: #2980b9;
      --border: #0d0d0d;
      --card-bg: #fffdf7;
      --mono: 'DM Mono', monospace;
      --serif: 'DM Serif Display', serif;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--paper);
      color: var(--ink);
      font-family: var(--mono);
      min-height: 100vh;
      padding: 0;
    }
    .masthead {
      background: var(--ink);
      color: var(--paper);
      padding: 2.5rem 3rem 2rem;
      border-bottom: 4px solid var(--accent);
      display: flex;
      flex-direction: column;
      gap: .5rem;
    }
    .masthead .eyebrow {
      font-size: .7rem;
      letter-spacing: .25em;
      text-transform: uppercase;
      opacity: .6;
    }
    .masthead h1 {
      font-family: var(--serif);
      font-size: clamp(2rem, 5vw, 3.5rem);
      line-height: 1.1;
    }
    .masthead .meta {
      font-size: .72rem;
      opacity: .5;
      margin-top: .4rem;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 1.5rem;
      padding: 2.5rem 3rem;
      max-width: 1400px;
    }
    .card {
      background: var(--card-bg);
      border: 2px solid var(--border);
      padding: 1.5rem 1.75rem;
      box-shadow: 4px 4px 0 var(--ink);
      transition: transform .15s, box-shadow .15s;
    }
    .card:hover {
      transform: translate(-2px, -2px);
      box-shadow: 6px 6px 0 var(--ink);
    }
    .card-title {
      font-family: var(--serif);
      font-size: 1.25rem;
      border-bottom: 1.5px solid var(--border);
      padding-bottom: .6rem;
      margin-bottom: 1rem;
    }
    .card-body {
      font-size: .82rem;
      line-height: 1.8;
      opacity: .85;
    }
    .item-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: .5rem;
    }
    .item-list li {
      font-size: .8rem;
      padding: .45rem .7rem;
      border-left: 3px solid var(--accent);
      background: rgba(192,57,43,.05);
      line-height: 1.5;
    }
    .badge {
      display: inline-block;
      background: var(--accent);
      color: #fff;
      font-size: .65rem;
      letter-spacing: .1em;
      text-transform: uppercase;
      padding: .15rem .55rem;
      margin-bottom: .5rem;
    }
    footer {
      padding: 1.5rem 3rem;
      font-size: .7rem;
      opacity: .4;
      border-top: 1px solid var(--border);
    }
    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(16px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .card { animation: fadeUp .4s ease both; }
    ${sections.map((_, i) => `.card:nth-child(${i + 1}) { animation-delay: ${i * 80}ms; }`).join("\n")}
  </style>
</head>
<body>
  <header class="masthead">
    <span class="eyebrow">Prefab Research Dashboard · MCP</span>
    <h1>${escHtml(title)}</h1>
    <p class="meta">Generated ${timestamp || new Date().toUTCString()}</p>
  </header>
  <main class="grid">
    ${sectionsHtml}
  </main>
  <footer>Powered by MCP Research Server · Prefab UI Transport</footer>
</body>
</html>`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ensureUiServer(port = 7788) {
  if (uiServer) return port;
  uiServer = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(currentHtmlContent || "<h1>No dashboard yet.</h1>");
  });
  uiServer.listen(port, "127.0.0.1");
  return port;
}

async function pushToPrefabUi({ title, sections, open_browser }) {
  if (!title) throw new Error("'title' is required.");
  if (!Array.isArray(sections) || sections.length === 0) throw new Error("'sections' must be a non-empty array.");

  const html = buildDashboardHtml({ title, sections, timestamp: new Date().toUTCString() });
  currentHtmlContent = html;

  await fs.ensureDir(UI_DIR);
  const htmlPath = path.join(UI_DIR, "dashboard.html");
  await fs.writeFile(htmlPath, html);

  const port = ensureUiServer(7788);
  const liveUrl = `http://127.0.0.1:${port}`;
  const fileUrl = `file://${htmlPath}`;

  return {
    ok: true,
    liveUrl,
    fileUrl,
    htmlPath,
    message: `Dashboard is live at ${liveUrl}  (also saved to ${htmlPath})`,
    openBrowser: open_browser || false,
  };
}

// ─── MCP server wiring ───────────────────────────────────────────────────────

const server = new Server(
  { name: "mcp-research-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "web_search_and_fetch",
      description: "Fetches a URL or performs a Wikipedia search for a query. Returns extracted text content.",
      inputSchema: {
        type: "object",
        properties: {
          url: { type: "string", description: "Full URL to fetch (optional if query is given)" },
          query: { type: "string", description: "Search query for Wikipedia (used when url is absent)" },
        },
      },
    },
    {
      name: "file_crud",
      description: "Create, read, update, or delete key-value entries in a persistent local JSON file.",
      inputSchema: {
        type: "object",
        required: ["operation"],
        properties: {
          operation: { type: "string", enum: ["create", "read", "update", "delete"] },
          key: { type: "string", description: "Entry key" },
          value: { description: "Value to store (any JSON-serialisable type)" },
          filename: { type: "string", description: "Logical file/namespace (default: 'default')" },
        },
      },
    },
    {
      name: "push_to_prefab_ui",
      description: "Renders a structured dashboard as a beautiful HTML page via Prefab UI. Returns a local URL to open in a browser.",
      inputSchema: {
        type: "object",
        required: ["title", "sections"],
        properties: {
          title: { type: "string", description: "Dashboard headline" },
          sections: {
            type: "array",
            items: {
              type: "object",
              properties: {
                heading: { type: "string" },
                content: { type: "string", description: "Prose content for this card" },
                items: { type: "array", items: { type: "string" }, description: "Bullet-list items" },
              },
            },
          },
          open_browser: { type: "boolean", description: "Hint to open the URL automatically" },
        },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    let result;
    if (name === "web_search_and_fetch") result = await webFetch(args);
    else if (name === "file_crud") result = await fileCrud(args);
    else if (name === "push_to_prefab_ui") result = await pushToPrefabUi(args);
    else throw new Error(`Unknown tool: ${name}`);

    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    return { content: [{ type: "text", text: `ERROR: ${err.message}` }], isError: true };
  }
});

// ─── start ───────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("MCP Research Server running on stdio.");
