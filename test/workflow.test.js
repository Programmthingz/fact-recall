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
  assert.equal(reappearedScan.mode, "manual_read_only_demo_scan");
  assert.equal(reappearedScan.sourceScope.limitations.some((item) =>
    item.includes("not exhaustive")
  ), true);
});
