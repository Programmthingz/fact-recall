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
import { importLocalFiles, localImportLimits } from "./local-library.js";
import {
  buildProvenanceTimeline
} from "./search.js";
import { createCombinedProvider } from "./providers/combined.js";
import { createDemoLibraryProvider } from "./providers/demo-library.js";
import { createLocalFilesProvider } from "./providers/local-files.js";
import { SourceProviderRegistry } from "./providers/registry.js";
import { createSharePointProvider } from "./providers/sharepoint.js";

export function createFactRecallWorkflow({
  documents = demoLibrary,
  now = () => new Date(),
  sharePointEnvironment = process.env
} = {}) {
  const localDocuments = documents.filter((document) => document.sourceType === "local_file");
  const claims = new Map();
  const scansByClaim = new Map();
  const tasks = new Map();
  const monitorsByTask = new Map();
  const providers = new SourceProviderRegistry([
    createLocalFilesProvider({ getDocuments: () => localDocuments }),
    createDemoLibraryProvider({
      getDocuments: () => documents.filter((document) => document.sourceType !== "local_file")
    }),
    createCombinedProvider({
      getDocuments: () => [
        ...documents.filter((document) => document.sourceType !== "local_file"),
        ...localDocuments
      ]
    }),
    createSharePointProvider({ environment: sharePointEnvironment })
  ]);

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
    if (input?.sourceScope === "sharepoint") {
      const sharePoint = providers.get("sharepoint").getStatus();
      if (!sharePoint.available) {
        throw new DomainError(
          `SharePoint is unavailable: ${sharePoint.detail} Microsoft Graph sign-in/search is not implemented; no local fallback will run. Choose local files or the synthetic demo instead.`,
          "SHAREPOINT_NOT_AVAILABLE"
        );
      }
    }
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

  function importFiles(files) {
    const imported = importLocalFiles(files, {
      existingDocuments: localDocuments,
      now: now()
    });
    localDocuments.push(...imported);
    return getLibrarySummary();
  }

  function getLibrarySummary() {
    return {
      limits: localImportLimits,
      importedFiles: localDocuments.map(({ id, title, sizeBytes, updatedAt }) => ({
        id,
        title,
        sizeBytes,
        updatedAt
      })),
      importedFileCount: localDocuments.length
    };
  }

  function getSourceProviders() {
    return providers.listStatus();
  }

  function removeLocalFile(documentId) {
    const fileIndex = localDocuments.findIndex((document) => document.id === documentId);
    if (fileIndex < 0) {
      throw new DomainError("Selected local file not found.", "NOT_FOUND");
    }

    localDocuments.splice(fileIndex, 1);
    const removedCandidateIds = new Set();
    for (const scans of scansByClaim.values()) {
      for (const scan of scans) {
        const wasSearched = scan.sourceScope.documentsSearched
          .some((document) => document.id === documentId);
        for (const candidate of scan.candidates) {
          if (candidate.documentId === documentId) removedCandidateIds.add(candidate.id);
        }
        scan.candidates = scan.candidates.filter((candidate) => candidate.documentId !== documentId);
        if (wasSearched) {
          scan.sourceScope.limitations.push(
            "A local source file was subsequently removed; its candidate evidence and related task records were cleared from this session."
          );
        }
        scan.timeline = buildProvenanceTimeline(scan.candidates);
      }
    }

    for (const [taskId, task] of tasks) {
      if (task.documentId === documentId || removedCandidateIds.has(task.candidateId)) {
        tasks.delete(taskId);
        monitorsByTask.delete(taskId);
      }
    }
    return getLibrarySummary();
  }

  function runReadOnlyScan(claimId) {
    const claim = getClaimOrThrow(claimId);
    if (claim.sourceScope === "sharepoint") {
      const sharePoint = providers.get("sharepoint");
      if (!sharePoint.getStatus().available) {
        return sharePoint.search(claim, [], {});
      }
    }
    const selectedProvider = providers.get(claim.sourceScope);
    const scopeDocuments = selectedProvider.getDocuments();
    const demoDocuments = providers.get("demo_library").getDocuments();
    const priorScans = scansByClaim.get(claimId);
    const previousScan = priorScans.at(-1);
    const alreadySeen = new Set(priorScans.flatMap((scan) =>
      scan.candidates.map((candidate) => candidate.documentId)
    ));
    const presentInPrevious = new Set(
      previousScan?.candidates.map((candidate) => candidate.documentId) ?? []
    );
    const readable = (documentId) => scopeDocuments.some((document) => document.id === documentId);
    const candidates = selectedProvider.search(
      claim,
      scopeDocuments,
      { now: now(), isSourceReadable: readable }
    ).map((candidate) => ({
      ...candidate,
      sourceType: scopeDocuments.find((document) => document.id === candidate.documentId)?.sourceType
        ?? "synthetic_demo",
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
      mode: `manual_read_only_${claim.sourceScope}_scan`,
      sourceScope: {
        label: claim.sourceScope === "local_files"
          ? "User-selected local files"
          : claim.sourceScope === "combined"
            ? "Selected local files and synthetic demo library"
            : claim.sourceScope === "sharepoint"
              ? "SharePoint"
              : "Synthetic Fact Recall demo library",
        description: claim.sourceScope === "local_files"
          ? `Searched all ${localDocuments.length} text files explicitly selected in this running session.`
          : claim.sourceScope === "combined"
            ? `Searched ${localDocuments.length} selected local files and ${demoDocuments.length} built-in fictional records.`
            : claim.sourceScope === "sharepoint"
              ? "A SharePoint scan is not available until the connector is implemented and authorized."
              : `Searched all ${demoDocuments.length} built-in fictional records stored with this local app.`,
        documentsSearched: scopeDocuments.map(({ id, title, updatedAt, sourceType }) => ({
          id,
          title,
          updatedAt,
          sourceType: sourceType ?? "synthetic_demo"
        })),
        limitations: [
          "No network request, Microsoft account, SharePoint connection, language model, or external service is used.",
          "Only the files explicitly selected in this run and/or the listed synthetic demo records were searched; results are not exhaustive.",
          "Only UTF-8 .txt, .md, and .csv text is supported. Image-only scans, PDFs, and Office files are not parsed.",
          "Matching requires nearby product and lead-time context; it is a deterministic heuristic, not AI or a calibrated probability.",
          "Selected file text is held only in server memory and is discarded when the server stops; source files are never modified.",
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
    importFiles,
    removeLocalFile,
    getLibrarySummary,
    getSourceProviders,
    reportClaim,
    runReadOnlyScan,
    createTaskForCandidate,
    decideTask,
    getClaimView
  };
}
