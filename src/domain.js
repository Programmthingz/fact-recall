import { randomUUID } from "node:crypto";

export class DomainError extends Error {
  constructor(message, code = "INVALID_INPUT") {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}

function requireRecord(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new DomainError("Request data must be an object.");
  }

  return input;
}

function requiredText(value, field) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new DomainError(`${field} is required.`);
  }

  return value.trim();
}

function validDate(value, field) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new DomainError(`${field} must be a valid date.`);
  }

  return date.toISOString();
}

export function createClaim(input, { id = randomUUID(), now = new Date() } = {}) {
  input = requireRecord(input);
  const title = requiredText(input.title, "title");
  const product = requiredText(input.product, "product");
  const attribute = requiredText(input.attribute, "attribute");
  const sourceScope = requiredText(input.sourceScope ?? "demo_library", "sourceScope");
  const originalValue = requiredText(input.originalValue, "originalValue");
  const correctedValue = requiredText(input.correctedValue, "correctedValue");

  for (const [field, value, limit] of [
    ["title", title, 160],
    ["product", product, 120],
    ["originalValue", originalValue, 500],
    ["correctedValue", correctedValue, 500]
  ]) {
    if (value.length > limit) {
      throw new DomainError(`${field} must be ${limit} characters or fewer.`);
    }
  }

  if (attribute !== "lead_time") {
    throw new DomainError("This local v1 currently supports lead-time and delivery-duration claims only.");
  }
  if (!["local_files", "demo_library", "combined", "sharepoint"].includes(sourceScope)) {
    throw new DomainError("sourceScope must be local_files, demo_library, combined, or sharepoint.");
  }
  if (originalValue === correctedValue) {
    throw new DomainError("The corrected value must differ from the original value.");
  }

  return {
    id,
    title,
    product,
    attribute,
    sourceScope,
    originalValue,
    correctedValue,
    reportedAt: new Date(now).toISOString(),
    status: "reported"
  };
}

export function createCandidateEvidence(input, { isSourceReadable }) {
  input = requireRecord(input);
  const documentId = requiredText(input.documentId, "documentId");

  if (typeof isSourceReadable !== "function" || isSourceReadable(documentId) !== true) {
    throw new DomainError(
      "Evidence can only be recorded for a source the current user can read.",
      "SOURCE_NOT_READABLE"
    );
  }

  const confidence = Number(input.confidence);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    throw new DomainError("confidence must be between 0 and 1.");
  }

  if (!["exact", "semantic"].includes(input.matchType)) {
    throw new DomainError("matchType must be exact or semantic.");
  }

  if (!["source_record", "copied_passage", "linked_reference", "date_sequence"].includes(input.relationship)) {
    throw new DomainError(
      "relationship must describe a source record, copied passage, linked reference, or date sequence."
    );
  }

  let sourceUrl;
  try {
    sourceUrl = new URL(requiredText(input.sourceUrl, "sourceUrl"));
  } catch {
    throw new DomainError("sourceUrl must be an HTTP(S), demo, or local reference.");
  }
  if (!["http:", "https:", "demo:", "local:"].includes(sourceUrl.protocol)) {
    throw new DomainError("sourceUrl must be an HTTP(S), demo, or local reference.");
  }

  if (!Array.isArray(input.confidenceReasons)) {
    throw new DomainError("confidenceReasons must be an array.");
  }

  return {
    id: input.id ?? randomUUID(),
    documentId,
    documentTitle: requiredText(input.documentTitle, "documentTitle"),
    sourceUrl: sourceUrl.href,
    excerpt: requiredText(input.excerpt, "excerpt"),
    observedAt: validDate(input.observedAt, "observedAt"),
    matchType: input.matchType,
    relationship: input.relationship,
    confidence,
    confidenceMethod: requiredText(input.confidenceMethod, "confidenceMethod"),
    confidenceReasons: input.confidenceReasons.map((reason) =>
      requiredText(reason, "confidenceReason")
    ),
    matchedValue: requiredText(input.matchedValue, "matchedValue"),
    ownerId: requiredText(input.ownerId, "ownerId"),
    ownerName: requiredText(input.ownerName, "ownerName"),
    derivedFromDocumentId: input.derivedFromDocumentId ?? null,
    derivationNote: input.derivationNote ?? null
  };
}

export function createCorrectionTask(input, { id = randomUUID() } = {}) {
  input = requireRecord(input);
  const originalValue = requiredText(input.originalValue, "originalValue");
  const proposedValue = requiredText(input.proposedValue, "proposedValue");
  if (originalValue === proposedValue) {
    throw new DomainError("The proposed value must differ from the original value.");
  }

  return {
    id,
    claimId: requiredText(input.claimId, "claimId"),
    candidateId: requiredText(input.candidateId, "candidateId"),
    documentId: requiredText(input.documentId, "documentId"),
    documentTitle: requiredText(input.documentTitle, "documentTitle"),
    sourceUrl: requiredText(input.sourceUrl, "sourceUrl"),
    ownerId: requiredText(input.ownerId, "ownerId"),
    ownerName: requiredText(input.ownerName, "ownerName"),
    originalValue,
    proposedValue,
    status: "pending_approval",
    approvedBy: null,
    rejectedBy: null,
    reviewedAt: null
  };
}

export function decideCorrectionTask(task, actorId, decision, { now = new Date() } = {}) {
  if (task.status !== "pending_approval") {
    throw new DomainError("Only a pending correction task can be decided.", "INVALID_STATE");
  }

  const approver = requiredText(actorId, "actorId");
  if (approver !== task.ownerId) {
    throw new DomainError("Only the assigned document owner can decide this task.", "FORBIDDEN");
  }
  if (!["approved", "rejected"].includes(decision)) {
    throw new DomainError("decision must be approved or rejected.");
  }

  return {
    ...task,
    status: decision,
    approvedBy: decision === "approved" ? approver : null,
    rejectedBy: decision === "rejected" ? approver : null,
    reviewedAt: new Date(now).toISOString()
  };
}

export function approveCorrectionTask(task, actorId, options) {
  return decideCorrectionTask(task, actorId, "approved", options);
}

export function rejectCorrectionTask(task, actorId, options) {
  return decideCorrectionTask(task, actorId, "rejected", options);
}

export function createMonitoringRecord(task, { id = randomUUID(), now = new Date() } = {}) {
  if (task.status !== "approved") {
    throw new DomainError(
      "Monitoring starts only after a correction task is approved.",
      "INVALID_STATE"
    );
  }

  return {
    id,
    claimId: task.claimId,
    documentId: task.documentId,
    valueToWatch: task.originalValue,
    status: "manual_recheck_available",
    createdAt: new Date(now).toISOString()
  };
}
