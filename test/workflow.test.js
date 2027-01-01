import test from "node:test";
import assert from "node:assert/strict";
import { demoLibrary } from "../src/demo-library.js";
import { createFactRecallWorkflow } from "../src/workflow.js";

test("tracks a sample candidate as new, absent, then reappeared without changing its source", () => {
  const documents = demoLibrary.map((document) => ({ ...document }));
  const sourceSnapshot = structuredClone(documents);
  const workflow = createFactRecallWorkflow({ documents });
  const claim = workflow.reportClaim({
    title: "AX7 standard lead time",
    product: "AX7",
    attribute: "lead_time",
    sourceScope: "demo_library",
    originalValue: "4 weeks",
    correctedValue: "6 weeks"
  });

  const firstScan = workflow.runReadOnlyScan(claim.id);
  const candidate = firstScan.candidates.find((item) =>
    item.documentId === "ax7-distributor-catalog"
  );
  assert.equal(candidate.observationState, "new");
  assert.equal(firstScan.candidates.some((item) =>
    item.documentId === "ax7-current-spec"
  ), false);

  const task = workflow.createTaskForCandidate(claim.id, candidate.id);
  const approved = workflow.decideTask(task.id, task.ownerId, "approved");
  assert.equal(approved.status, "approved");
  assert.equal(workflow.getClaimView(claim.id).monitoringRecords.length, 1);
  assert.deepEqual(documents, sourceSnapshot);

  documents.splice(documents.findIndex((item) => item.id === candidate.documentId), 1);
  const absentScan = workflow.runReadOnlyScan(claim.id);
  assert.equal(absentScan.candidates.some((item) =>
    item.documentId === candidate.documentId
  ), false);

  documents.push(sourceSnapshot.find((item) => item.id === candidate.documentId));
  const reappearedScan = workflow.runReadOnlyScan(claim.id);
  const reappeared = reappearedScan.candidates.find((item) =>
    item.documentId === candidate.documentId
  );
  assert.equal(reappeared.observationState, "reappeared");
  assert.equal(reappearedScan.mode, "manual_read_only_demo_library_scan");
  assert.equal(reappearedScan.sourceScope.limitations.some((item) =>
    item.includes("not exhaustive")
  ), true);
});

test("keeps local imports in memory and scopes local scans to user-selected files", () => {
  const workflow = createFactRecallWorkflow({
    now: () => new Date("2026-02-01T10:00:00.000Z")
  });
  const library = workflow.importFiles([{
    name: "AX7-lead-time.txt",
    content: "AX7 standard lead time is four weeks after order approval."
  }]);
  assert.equal(library.importedFileCount, 1);
  assert.equal(JSON.stringify(library).includes("four weeks"), false);

  const claim = workflow.reportClaim({
    title: "AX7 lead time",
    product: "AX7",
    attribute: "lead_time",
    sourceScope: "local_files",
    originalValue: "4 weeks",
    correctedValue: "6 weeks"
  });
  const scan = workflow.runReadOnlyScan(claim.id);

  assert.equal(scan.sourceScope.documentsSearched.length, 1);
  assert.equal(scan.sourceScope.documentsSearched[0].sourceType, "local_file");
  assert.equal(scan.candidates.length, 1);
  assert.equal(scan.candidates[0].sourceType, "local_file");
  assert.equal(scan.timeline.connections.length, 0);
  assert.match(scan.timeline.caveat, /not inferred/);

  const combinedClaim = workflow.reportClaim({
    title: "AX7 combined scope",
    product: "AX7",
    attribute: "lead_time",
    sourceScope: "combined",
    originalValue: "4 weeks",
    correctedValue: "6 weeks"
  });
  const combinedScan = workflow.runReadOnlyScan(combinedClaim.id);
  assert.equal(combinedScan.sourceScope.documentsSearched.length, 7);
  assert.deepEqual(
    new Set(combinedScan.candidates.map((candidate) => candidate.sourceType)),
    new Set(["local_file", "synthetic_demo"])
  );
});

test("removing a local file purges its evidence and related demo task from session memory", () => {
  const workflow = createFactRecallWorkflow();
  const library = workflow.importFiles([{
    name: "AX7-lead-time.txt",
    content: "AX7 standard lead time is four weeks after order approval."
  }]);
  const claim = workflow.reportClaim({
    title: "AX7 lead time",
    product: "AX7",
    attribute: "lead_time",
    sourceScope: "local_files",
    originalValue: "4 weeks",
    correctedValue: "6 weeks"
  });
  const scan = workflow.runReadOnlyScan(claim.id);
  const candidate = scan.candidates[0];
  workflow.createTaskForCandidate(claim.id, candidate.id);

  const summary = workflow.removeLocalFile(library.importedFiles[0].id);
  const view = workflow.getClaimView(claim.id);
  assert.equal(summary.importedFileCount, 0);
  assert.equal(view.latestScan.candidates.length, 0);
  assert.equal(view.latestScan.timeline.items.length, 0);
  assert.equal(view.latestScan.sourceScope.documentsSearched.length, 1);
  assert.equal(view.latestScan.sourceScope.limitations.some((item) => item.includes("subsequently removed")), true);
  assert.equal(view.tasks.length, 0);
  assert.equal(JSON.stringify(view).includes("four weeks"), false);
});
