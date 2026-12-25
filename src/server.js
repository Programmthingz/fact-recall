import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { DomainError, createClaim } from "./domain.js";

const publicDirectory = new URL("../public/", import.meta.url);
const MAX_BODY_BYTES = 16 * 1024;

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new DomainError("Request body exceeds the 16 KB limit.");
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new DomainError("Request body must be valid JSON.");
  }
}

export function createAppServer() {
  const claims = [];

  return createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");

    try {
      if (request.method === "GET" && url.pathname === "/") {
        const html = await readFile(new URL("index.html", publicDirectory));
        response.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-security-policy": "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
          "x-content-type-options": "nosniff",
          "x-frame-options": "DENY"
        });
        response.end(html);
        return;
      }

      if (request.method === "GET" && url.pathname === "/app.js") {
        const script = await readFile(new URL("app.js", publicDirectory));
        response.writeHead(200, {
          "content-type": "text/javascript; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff"
        });
        response.end(script);
        return;
      }

      if (request.method === "GET" && url.pathname === "/styles.css") {
        const stylesheet = await readFile(new URL("styles.css", publicDirectory));
        response.writeHead(200, {
          "content-type": "text/css; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff"
        });
        response.end(stylesheet);
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/health") {
        sendJson(response, 200, {
          status: "ok",
          product: "Fact Recall",
          integrations: { sharePoint: "not_configured", languageModel: "not_configured" },
          persistence: "memory_only",
          sourceChanges: "disabled"
        });
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/claims") {
        sendJson(response, 200, { claims });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/claims") {
        const claim = createClaim(await readJson(request));
        claims.push(claim);
        sendJson(response, 201, { claim });
        return;
      }

      sendJson(response, 404, { error: "Not found." });
    } catch (error) {
      if (error instanceof DomainError) {
        sendJson(response, error.code === "FORBIDDEN" ? 403 : 400, {
          error: error.message,
          code: error.code
        });
        return;
      }

      console.error("Request failed:", error);
      sendJson(response, 500, { error: "The request could not be completed." });
    }
  });
}

const invokedPath = process.argv[1] ? fileURLToPath(import.meta.url) : null;
if (invokedPath && invokedPath === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? "127.0.0.1";

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  createAppServer().listen(port, host, () => {
    console.log(`Fact Recall is available at http://${host}:${port}`);
  });
}
