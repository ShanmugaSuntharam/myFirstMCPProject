# MCP Research Server

A Model Context Protocol server with **3 tools**, a **local file store**, and a **Prefab-powered live dashboard UI**.

---

## Tools

| # | Tool | What it does |
|---|------|-------------|
| 1 | `web_search_and_fetch` | Fetches any URL or Wikipedia query; returns stripped text |
| 2 | `file_crud` | CRUD operations on a local JSON store (`data/store.json`) |
| 3 | `push_to_prefab_ui` | Builds a beautiful HTML dashboard and serves it at `http://127.0.0.1:7788` |

---

## Quick Start

```bash
# 1. Install
cd mcp-research-server
npm install

# 2. Test-run the server (standalone)
node src/server.js
```

---

## Connect to Claude Desktop

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or
`%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "research-server": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/mcp-research-server/src/server.js"]
    }
  }
}
```

Restart Claude Desktop — you'll see the hammer 🔨 icon confirming the tools are loaded.

---

## Connect to VS Code (Copilot / Cline)

Add to `.vscode/mcp.json`:
```json
{
  "servers": {
    "research-server": {
      "type": "stdio",
      "command": "node",
      "args": ["src/server.js"]
    }
  }
}
```

---

## The Demo Prompt

Open `AGENT_PROMPT.md` and paste its contents into Claude. The agent will:

1. **Fetch** Tata Sons ownership data from Wikipedia
2. **Save** it to `data/store.json` under the `tata_research` namespace
3. **Render** a live dashboard at `http://127.0.0.1:7788`

---

## Project Structure

```
mcp-research-server/
├── src/
│   └── server.js          ← MCP server (all 3 tools)
├── data/
│   ├── store.json         ← auto-created JSON file store
│   └── ui/
│       └── dashboard.html ← auto-created HTML dashboard
├── AGENT_PROMPT.md        ← copy-paste prompt for the agent
├── claude_desktop_config.json
└── README.md
```

---

## Tool API Reference

### `web_search_and_fetch`
```json
{ "url": "https://..." }
// OR
{ "query": "Tata Sons shareholders" }
```

### `file_crud`
```json
{ "operation": "create", "key": "shareholders", "value": "Tata Trusts 66%", "filename": "tata_research" }
{ "operation": "read",   "filename": "tata_research" }
{ "operation": "update", "key": "shareholders", "value": "updated value", "filename": "tata_research" }
{ "operation": "delete", "key": "shareholders", "filename": "tata_research" }
```

### `push_to_prefab_ui`
```json
{
  "title": "My Dashboard",
  "sections": [
    { "heading": "Overview", "content": "Some prose..." },
    { "heading": "Key Points", "items": ["Point A", "Point B"] }
  ]
}
```
Returns `{ liveUrl, fileUrl, htmlPath }`.
Open `liveUrl` in any browser — it auto-refreshes on next push.
