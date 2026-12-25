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
  const originalValue = requiredText(input.originalValue, "originalValue");
  const correctedValue = requiredText(input.correctedValue, "correctedValue");

  if (originalValue === correctedValue) {
    throw new DomainError("The corrected value must differ from the original value.");
  }

  return {
    id,
    title,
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

  if (!["copied_passage", "linked_reference", "date_sequence"].includes(input.relationship)) {
    throw new DomainError(
      "relationship must be copied_passage, linked_reference, or date_sequence."
    );
  }

  let sourceUrl;
  try {
    sourceUrl = new URL(requiredText(input.sourceUrl, "sourceUrl"));
  } catch {
    throw new DomainError("sourceUrl must be an HTTP(S) URL.");
  }
  if (!["http:", "https:"].includes(sourceUrl.protocol)) {
    throw new DomainError("sourceUrl must be an HTTP(S) URL.");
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
    confidence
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
    ownerId: requiredText(input.ownerId, "ownerId"),
    originalValue,
    proposedValue,
    status: "pending_approval",
    approvedBy: null,
    approvedAt: null
  };
}

export function approveCorrectionTask(task, actorId, { now = new Date() } = {}) {
  if (task.status !== "pending_approval") {
    throw new DomainError("Only a pending correction task can be approved.", "INVALID_STATE");
  }

  const approver = requiredText(actorId, "actorId");
  if (approver !== task.ownerId) {
    throw new DomainError("Only the assigned document owner can approve this task.", "FORBIDDEN");
  }

  return {
    ...task,
    status: "approved",
    approvedBy: approver,
    approvedAt: new Date(now).toISOString()
  };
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
    status: "planned",
    createdAt: new Date(now).toISOString()
  };
}
