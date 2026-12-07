import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const DIST = path.resolve("dist");
const TYPES = { ".m4a": "audio/mp4", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".ico": "image/x-icon", ".xml": "application/xml", ".txt": "text/plain" };

export async function serve() {
  const server = createServer(async (req, res) => {
    let file = path.join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (file !== DIST && !file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
    try {
      if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
      const bytes = await readFile(file);
      const headers = { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "accept-ranges": "bytes" };
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
      if (range) {
        const first = Number(range[1]), last = Math.min(range[2] ? Number(range[2]) : bytes.length - 1, bytes.length - 1);
        if (first > last) { res.writeHead(416, { "content-range": "bytes */" + bytes.length }).end(); return; }
        res.writeHead(206, { ...headers, "content-range": "bytes " + first + "-" + last + "/" + bytes.length, "content-length": last - first + 1 }).end(bytes.subarray(first, last + 1));
      } else res.writeHead(200, { ...headers, "content-length": bytes.length }).end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}
