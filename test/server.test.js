import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer, createWorkflowServer, validateLoopbackHost } from "../src/server.js";
import { createFactRecallWorkflow } from "../src/workflow.js";

async function startServer(t, server = createAppServer()) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test("allows only explicit IP loopback bind addresses", () => {
  assert.equal(validateLoopbackHost("127.0.0.1"), "127.0.0.1");
  assert.equal(validateLoopbackHost("::1"), "::1");
  assert.throws(() => validateLoopbackHost("0.0.0.0"), /cannot bind to a network interface/);
  assert.throws(() => validateLoopbackHost("localhost"), /cannot bind to a network interface/);
});

test("serves the local UI and makes unconfigured integrations explicit", async (t) => {
  const baseUrl = await startServer(t);
  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal((await fetch(`${baseUrl}/styles.css`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/app.js`)).status, 200);

  const health = await fetch(`${baseUrl}/api/health`).then((response) => response.json());
  assert.equal(health.mode, "local_first_single_process");
  assert.equal(health.demoDocuments, 6);
  assert.deepEqual(health.supportedLocalFormats, [".txt", ".md", ".csv"]);
  assert.equal(health.localFiles, "selected_by_user_memory_only");
  assert.equal(health.integrations.sharePoint, "not_connected");
  assert.equal(health.integrations.languageModel, "not_connected");
  assert.equal(health.sourceProviders.sharepoint, "configuration_required");
  assert.equal(health.persistence, "memory_only");
  assert.equal(health.sourceChanges, "read_only");
});

test("exposes source choices and rejects unavailable SharePoint without local fallback", async (t) => {
  const workflow = createFactRecallWorkflow({ sharePointEnvironment: {} });
  const baseUrl = await startServer(t, createWorkflowServer(workflow));
  const response = await fetch(`${baseUrl}/api/providers`);
  assert.equal(response.status, 200);
  const { providers } = await response.json();
  assert.deepEqual(providers.map((provider) => provider.id), [
    "local_files",
    "demo_library",
    "combined",
    "sharepoint"
  ]);
  assert.equal(providers.find((provider) => provider.id === "local_files").available, true);
  assert.equal(providers.find((provider) => provider.id === "sharepoint").available, false);

  const claimResponse = await fetch(`${baseUrl}/api/claims`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "AX7 lead time",
      product: "AX7",
      attribute: "lead_time",
      sourceScope: "sharepoint",
      originalValue: "4 weeks",
      correctedValue: "6 weeks"
    })
  });
  assert.equal(claimResponse.status, 503);
  assert.match((await claimResponse.json()).error, /Microsoft Graph sign-in\/search is not implemented/);
  assert.equal(workflow.listClaims().length, 0);
});

test("runs the local report, evidence, approval, rejection, and read-only recheck workflow", async (t) => {
  const baseUrl = await startServer(t);
  const created = await fetch(`${baseUrl}/api/claims`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Model X lead time",
      product: "AX7",
      attribute: "lead_time",
      sourceScope: "demo_library",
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
  assert.match(semanticMatch.confidenceMethod, /Context-checked duration equivalence/);
  assert.ok(semanticMatch.confidenceReasons[0].includes("equivalent"));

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

test("imports explicitly selected local text and searches only the requested local scope", async (t) => {
  const baseUrl = await startServer(t);
  const selectedText = "AX7 lead time is four weeks after order confirmation.";
  const imported = await fetch(`${baseUrl}/api/library/import`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      files: [{ name: "AX7-delivery.md", content: selectedText }]
    })
  });
  assert.equal(imported.status, 201);
  const { library } = await imported.json();
  assert.equal(library.importedFileCount, 1);
  assert.equal(JSON.stringify(library).includes(selectedText), false);
  assert.deepEqual(library.limits.supportedExtensions, [".txt", ".md", ".csv"]);

  const created = await fetch(`${baseUrl}/api/claims`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "AX7 delivery lead time",
      product: "AX7",
      attribute: "lead_time",
      sourceScope: "local_files",
      originalValue: "4 weeks",
      correctedValue: "6 weeks"
    })
  });
  const { claim } = await created.json();
  const response = await fetch(`${baseUrl}/api/claims/${claim.id}/scans`, { method: "POST" });
  const { scan } = await response.json();

  assert.equal(scan.sourceScope.label, "User-selected local files");
  assert.equal(scan.sourceScope.documentsSearched.length, 1);
  assert.equal(scan.candidates.length, 1);
  assert.equal(scan.candidates[0].sourceType, "local_file");
  assert.match(scan.candidates[0].sourceUrl, /^local:\/\//);
  assert.match(scan.candidates[0].excerpt, /four weeks/i);
  assert.equal(JSON.stringify(scan.sourceScope).includes(selectedText), false);
});

test("rejects unsupported and binary-looking imports with actionable errors", async (t) => {
  const baseUrl = await startServer(t);
  const unsupported = await fetch(`${baseUrl}/api/library/import`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ files: [{ name: "proposal.pdf", content: "not parsed" }] })
  });
  assert.equal(unsupported.status, 415);
  assert.match((await unsupported.json()).error, /Supported formats are .txt, .md, and .csv/);

  const binary = await fetch(`${baseUrl}/api/library/import`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ files: [{ name: "binary.txt", content: "\u0000\u0001\u0002" }] })
  });
  assert.equal(binary.status, 400);
  assert.match((await binary.json()).error, /binary or unsupported control characters/);
});

test("removes a selected local file and purges its evidence from active session records", async (t) => {
  const baseUrl = await startServer(t);
  const imported = await fetch(`${baseUrl}/api/library/import`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      files: [{ name: "AX7-lead-time.txt", content: "AX7 lead time: four weeks." }]
    })
  }).then((response) => response.json());
  const fileId = imported.library.importedFiles[0].id;

  const claim = await fetch(`${baseUrl}/api/claims`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "AX7 lead time",
      product: "AX7",
      attribute: "lead_time",
      sourceScope: "local_files",
      originalValue: "4 weeks",
      correctedValue: "6 weeks"
    })
  }).then((response) => response.json());
  const scan = await fetch(`${baseUrl}/api/claims/${claim.claim.id}/scans`, {
    method: "POST"
  }).then((response) => response.json());
  assert.equal(scan.scan.candidates.length, 1);

  const removed = await fetch(`${baseUrl}/api/library/${fileId}`, { method: "DELETE" });
  assert.equal(removed.status, 200);
  assert.equal((await removed.json()).library.importedFileCount, 0);

  const view = await fetch(`${baseUrl}/api/claims/${claim.claim.id}`).then((response) => response.json());
  assert.equal(view.latestScan.candidates.length, 0);
  assert.equal(JSON.stringify(view).includes("four weeks"), false);
});
