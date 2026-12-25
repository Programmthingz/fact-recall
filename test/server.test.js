import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.js";

async function startServer(t) {
  const server = createAppServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test("serves the local UI and makes unconfigured integrations explicit", async (t) => {
  const baseUrl = await startServer(t);
  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal((await fetch(`${baseUrl}/styles.css`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/app.js`)).status, 200);

  const health = await fetch(`${baseUrl}/api/health`).then((response) => response.json());
  assert.equal(health.integrations.sharePoint, "not_configured");
  assert.equal(health.integrations.languageModel, "not_configured");
  assert.equal(health.sourceChanges, "disabled");
});

test("records valid claims in memory and rejects invalid input", async (t) => {
  const baseUrl = await startServer(t);
  const created = await fetch(`${baseUrl}/api/claims`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Model X lead time",
      originalValue: "4 weeks",
      correctedValue: "6 weeks"
    })
  });
  assert.equal(created.status, 201);

  const claims = await fetch(`${baseUrl}/api/claims`).then((response) => response.json());
  assert.equal(claims.claims.length, 1);
  assert.equal(claims.claims[0].originalValue, "4 weeks");

  const invalid = await fetch(`${baseUrl}/api/claims`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Missing values" })
  });
  assert.equal(invalid.status, 400);
});
