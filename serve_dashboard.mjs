import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_FILE = path.join(__dirname, "data", "ui", "dashboard.html");
const PORT = 7788;

const server = http.createServer((req, res) => {
  const html = fs.readFileSync(HTML_FILE, "utf8");
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Dashboard live at http://127.0.0.1:${PORT}`);
});
