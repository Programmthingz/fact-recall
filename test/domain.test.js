import test from "node:test";
import assert from "node:assert/strict";
import {
  approveCorrectionTask,
  createCandidateEvidence,
  createClaim,
  createCorrectionTask,
  createMonitoringRecord
} from "../src/domain.js";

const sampleEvidence = {
  documentId: "doc-1",
  documentTitle: "Product sheet",
  sourceUrl: "https://example.test/doc-1",
  excerpt: "Lead time: 4 weeks",
  observedAt: "2026-01-15T10:00:00Z",
  matchType: "exact",
  relationship: "copied_passage",
  confidence: 0.92
};

test("creates a reported claim with distinct original and corrected values", () => {
  const claim = createClaim(
    { title: "Model X lead time", originalValue: "4 weeks", correctedValue: "6 weeks" },
    { id: "claim-1", now: new Date("2026-01-01T00:00:00Z") }
  );

  assert.equal(claim.id, "claim-1");
  assert.equal(claim.status, "reported");
  assert.equal(claim.originalValue, "4 weeks");
  assert.throws(
    () => createClaim({ title: "x", originalValue: "4", correctedValue: "4" }),
    /must differ/
  );
  assert.throws(() => createClaim(null), /must be an object/);
});

test("rejects evidence unless the source access check allows it", () => {
  assert.throws(
    () => createCandidateEvidence(sampleEvidence, { isSourceReadable: () => false }),
    { code: "SOURCE_NOT_READABLE" }
  );

  const evidence = createCandidateEvidence(sampleEvidence, {
    isSourceReadable: (documentId) => documentId === "doc-1"
  });
  assert.equal(evidence.confidence, 0.92);
  assert.equal(evidence.relationship, "copied_passage");
});

test("validates candidate confidence, match metadata, and safe source URLs", () => {
  assert.throws(
    () => createCandidateEvidence({ ...sampleEvidence, confidence: 1.1 }, {
      isSourceReadable: () => true
    }),
    /between 0 and 1/
  );
  assert.throws(
    () => createCandidateEvidence({ ...sampleEvidence, matchType: "guess" }, {
      isSourceReadable: () => true
    }),
    /matchType/
  );
  assert.throws(
    () => createCandidateEvidence({ ...sampleEvidence, sourceUrl: "javascript:alert(1)" }, {
      isSourceReadable: () => true
    }),
    /HTTP\(S\)/
  );
});

test("correction tasks require approval by their assigned document owner", () => {
  const task = createCorrectionTask({
    claimId: "claim-1",
    candidateId: "candidate-1",
    documentId: "doc-1",
    ownerId: "owner-1",
    originalValue: "4 weeks",
    proposedValue: "6 weeks"
  }, { id: "task-1" });

  assert.equal(task.status, "pending_approval");
  assert.throws(
    () => approveCorrectionTask(task, "other-user"),
    { code: "FORBIDDEN" }
  );

  const approved = approveCorrectionTask(task, "owner-1", {
    now: new Date("2026-01-20T00:00:00Z")
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.approvedBy, "owner-1");
  assert.equal(task.status, "pending_approval");
});

test("monitoring record cannot be created before approval", () => {
  const task = createCorrectionTask({
    claimId: "claim-1",
    candidateId: "candidate-1",
    documentId: "doc-1",
    ownerId: "owner-1",
    originalValue: "4 weeks",
    proposedValue: "6 weeks"
  });

  assert.throws(
    () => createMonitoringRecord(task),
    { code: "INVALID_STATE" }
  );

  const approved = approveCorrectionTask(task, "owner-1");
  const monitor = createMonitoringRecord(approved, { id: "monitor-1" });
  assert.equal(monitor.status, "planned");
  assert.equal(monitor.valueToWatch, "4 weeks");
});
