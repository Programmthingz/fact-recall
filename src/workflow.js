import { randomUUID } from "node:crypto";
import {
  approveCorrectionTask,
  createClaim,
  createCorrectionTask,
  createMonitoringRecord,
  rejectCorrectionTask,
  DomainError
} from "./domain.js";
import { demoLibrary } from "./demo-library.js";
import { buildProvenanceTimeline, searchDemoDocuments } from "./search.js";

export function createFactRecallWorkflow({
  documents = demoLibrary,
  now = () => new Date()
} = {}) {
  const claims = new Map();
  const scansByClaim = new Map();
  const tasks = new Map();
  const monitorsByTask = new Map();

  function getClaimOrThrow(claimId) {
    const claim = claims.get(claimId);
    if (!claim) {
      throw new DomainError("Claim not found.", "NOT_FOUND");
    }
    return claim;
  }

  function getTaskOrThrow(taskId) {
    const task = tasks.get(taskId);
    if (!task) {
      throw new DomainError("Correction task not found.", "NOT_FOUND");
    }
    return task;
  }

  function reportClaim(input) {
    const claim = createClaim(input, { now: now() });
    claims.set(claim.id, claim);
    scansByClaim.set(claim.id, []);
    return claim;
  }

  function listClaims() {
    return [...claims.values()].sort((left, right) =>
      right.reportedAt.localeCompare(left.reportedAt)
    );
  }

  function runReadOnlyScan(claimId) {
    const claim = getClaimOrThrow(claimId);
    const priorScans = scansByClaim.get(claimId);
    const previousScan = priorScans.at(-1);
    const alreadySeen = new Set(priorScans.flatMap((scan) =>
      scan.candidates.map((candidate) => candidate.documentId)
    ));
    const presentInPrevious = new Set(
      previousScan?.candidates.map((candidate) => candidate.documentId) ?? []
    );
    const candidates = searchDemoDocuments(claim, documents, {
      isSourceReadable: (documentId) => documents.some((document) => document.id === documentId)
    }).map((candidate) => ({
      ...candidate,
      observationState: !alreadySeen.has(candidate.documentId)
        ? "new"
        : presentInPrevious.has(candidate.documentId)
          ? "still_present"
          : "reappeared"
    }));

    const scan = {
      id: randomUUID(),
      claimId,
      scanNumber: priorScans.length + 1,
      scannedAt: now().toISOString(),
      mode: "manual_read_only_demo_scan",
      sourceScope: {
        label: "Synthetic Fact Recall demo library",
        description: `Searched all ${documents.length} built-in fictional documents stored with this local app.`,
        documentsSearched: documents.map(({ id, title, updatedAt }) => ({ id, title, updatedAt })),
        limitations: [
          "No Microsoft account, tenant, SharePoint connection, or live source was queried.",
          "Only the built-in synthetic sample documents were searched; findings are not exhaustive.",
          "Matching uses exact text and simple duration equivalence only; scores are heuristic, not calibrated or AI-generated.",
          "This scan is read-only and never edits a source document."
        ]
      },
      candidates,
      timeline: buildProvenanceTimeline(candidates)
    };

    priorScans.push(scan);
    return scan;
  }

  function createTaskForCandidate(claimId, candidateId) {
    const claim = getClaimOrThrow(claimId);
    const latestScan = scansByClaim.get(claimId).at(-1);
    const candidate = latestScan?.candidates.find((item) => item.id === candidateId);
    if (!candidate) {
      throw new DomainError("Candidate is not part of the latest scan.", "NOT_FOUND");
    }

    const existing = [...tasks.values()].find((task) =>
      task.claimId === claimId && task.candidateId === candidateId
    );
    if (existing) {
      throw new DomainError("A correction task already exists for this candidate.", "CONFLICT");
    }

    const task = createCorrectionTask({
      claimId,
      candidateId,
      documentId: candidate.documentId,
      documentTitle: candidate.documentTitle,
      sourceUrl: candidate.sourceUrl,
      ownerId: candidate.ownerId,
      ownerName: candidate.ownerName,
      originalValue: claim.originalValue,
      proposedValue: claim.correctedValue
    });
    tasks.set(task.id, task);
    return task;
  }

  function decideTask(taskId, actorId, decision) {
    const task = getTaskOrThrow(taskId);
    const decided = decision === "approved"
      ? approveCorrectionTask(task, actorId, { now: now() })
      : decision === "rejected"
        ? rejectCorrectionTask(task, actorId, { now: now() })
        : null;
    if (!decided) {
      throw new DomainError("decision must be approved or rejected.");
    }

    tasks.set(taskId, decided);
    if (decided.status === "approved" && !monitorsByTask.has(taskId)) {
      monitorsByTask.set(taskId, createMonitoringRecord(decided, { now: now() }));
    }
    return decided;
  }

  function getClaimView(claimId) {
    const claim = getClaimOrThrow(claimId);
    const scans = scansByClaim.get(claimId);
    const claimTasks = [...tasks.values()].filter((task) => task.claimId === claimId);
    const monitoringRecords = claimTasks
      .map((task) => monitorsByTask.get(task.id))
      .filter(Boolean);

    return {
      claim,
      scans,
      latestScan: scans.at(-1) ?? null,
      tasks: claimTasks,
      monitoringRecords
    };
  }

  return {
    listClaims,
    reportClaim,
    runReadOnlyScan,
    createTaskForCandidate,
    decideTask,
    getClaimView
  };
}
