const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const publicRoot = path.resolve(__dirname, "public");
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

http.createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }
  if (pathname === "/config.js") {
    const apiBase =
      process.env.ATLAS_API_BASE ||
      (() => {
        const host = (request.headers.host || "localhost").split(":")[0];
        const apiPort = process.env.ATLAS_API_PORT || "8000";
        return `http://${host}:${apiPort}`;
      })();
    response.writeHead(200, { "Content-Type": contentTypes[".js"], "Cache-Control": "no-store" });
    if (request.method === "HEAD") response.end();
    else response.end(`window.ATLAS_API_BASE = ${JSON.stringify(apiBase)};\n`);
    return;
  }
  const candidate = path.resolve(publicRoot, `.${pathname}`);
  if (candidate !== publicRoot && !candidate.startsWith(publicRoot + path.sep)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  const send = (file) => {
    const type = contentTypes[path.extname(file).toLowerCase()] || "application/octet-stream";
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    if (request.method === "HEAD") response.end();
    else fs.createReadStream(file).pipe(response);
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end("Method not allowed");
    return;
  }
  fs.stat(candidate, (error, info) => {
    if (!error && info.isFile()) {
      send(candidate);
      return;
    }
    if (path.extname(pathname)) {
      response.writeHead(404).end("Not found");
      return;
    }
    send(path.join(publicRoot, "index.html"));
  });
}).listen(Number(process.env.PORT || 5173), "127.0.0.1", () => {
  console.log(`Atlas frontend ready at http://127.0.0.1:${process.env.PORT || 5173}`);
});
