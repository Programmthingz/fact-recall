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
  assert.equal(health.mode, "synthetic_local_demo");
  assert.equal(health.demoDocuments, 6);
  assert.equal(health.integrations.sharePoint, "not_connected");
  assert.equal(health.integrations.languageModel, "not_connected");
  assert.equal(health.persistence, "memory_only");
  assert.equal(health.sourceChanges, "read_only");
});

test("runs the local report, evidence, approval, rejection, and read-only recheck workflow", async (t) => {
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
  const { claim } = await created.json();

  const firstScanResponse = await fetch(`${baseUrl}/api/claims/${claim.id}/scans`, {
    method: "POST"
  });
  assert.equal(firstScanResponse.status, 201);
  const { scan: firstScan } = await firstScanResponse.json();
  assert.equal(firstScan.sourceScope.documentsSearched.length, 6);
  assert.deepEqual(new Set(firstScan.candidates.map((candidate) => candidate.matchType)), new Set(["exact", "semantic"]));
  assert.ok(firstScan.timeline.connections.length > 0);

  const semanticMatch = firstScan.candidates.find((candidate) =>
    candidate.documentId === "ax7-distributor-catalog"
  );
  assert.equal(semanticMatch.matchedValue, "28 days");
  assert.equal(semanticMatch.confidenceMethod, "rule_based_demo");
  assert.ok(semanticMatch.confidenceReasons[0].includes('"4 weeks"'));

  const approvedTaskResponse = await fetch(`${baseUrl}/api/claims/${claim.id}/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ candidateId: semanticMatch.id })
  });
  assert.equal(approvedTaskResponse.status, 201);
  const { task: approvedTask } = await approvedTaskResponse.json();

  const forbiddenDecision = await fetch(`${baseUrl}/api/tasks/${approvedTask.id}/decision`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ actorId: "someone-else", decision: "approved" })
  });
  assert.equal(forbiddenDecision.status, 403);

  const approvedResponse = await fetch(`${baseUrl}/api/tasks/${approvedTask.id}/decision`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ actorId: approvedTask.ownerId, decision: "approved" })
  });
  assert.equal(approvedResponse.status, 200);
  assert.equal((await approvedResponse.json()).task.status, "approved");

  const rejectedCandidate = firstScan.candidates.find((candidate) =>
    candidate.documentId === "ax7-sales-sheet"
  );
  const rejectedTaskResponse = await fetch(`${baseUrl}/api/claims/${claim.id}/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ candidateId: rejectedCandidate.id })
  });
  const { task: rejectedTask } = await rejectedTaskResponse.json();
  const rejectedResponse = await fetch(`${baseUrl}/api/tasks/${rejectedTask.id}/decision`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ actorId: rejectedTask.ownerId, decision: "rejected" })
  });
  assert.equal(rejectedResponse.status, 200);
  assert.equal((await rejectedResponse.json()).task.status, "rejected");

  const repeatedScanResponse = await fetch(`${baseUrl}/api/claims/${claim.id}/scans`, {
    method: "POST"
  });
  const { scan: repeatedScan } = await repeatedScanResponse.json();
  assert.equal(repeatedScan.candidates.find((candidate) =>
    candidate.documentId === "ax7-distributor-catalog"
  ).observationState, "still_present");

  const claimView = await fetch(`${baseUrl}/api/claims/${claim.id}`).then((response) => response.json());
  assert.equal(claimView.monitoringRecords.length, 1);
  assert.equal(claimView.monitoringRecords[0].status, "manual_recheck_available");
  assert.equal(claimView.tasks.length, 2);
  assert.equal(claimView.tasks.find((candidate) => candidate.id === rejectedTask.id).status, "rejected");

  const invalid = await fetch(`${baseUrl}/api/claims`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Missing values" })
  });
  assert.equal(invalid.status, 400);
});
