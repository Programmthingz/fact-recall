import { createCandidateEvidence } from "./domain.js";

const numberWords = new Map([
  ["a", "1"],
  ["an", "1"],
  ["one", "1"],
  ["two", "2"],
  ["three", "3"],
  ["four", "4"],
  ["five", "5"],
  ["six", "6"],
  ["seven", "7"],
  ["eight", "8"],
  ["nine", "9"],
  ["ten", "10"]
]);

const dayFactors = new Map([
  ["day", 1],
  ["week", 7],
  ["month", 30]
]);

function normalizeText(value) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (word) =>
      numberWords.get(word)
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function phraseOccurs(phrase, text) {
  const phraseTokens = normalizeText(phrase).split(" ").filter(Boolean);
  const textTokens = normalizeText(text).split(" ").filter(Boolean);
  if (phraseTokens.length === 0 || phraseTokens.length > textTokens.length) {
    return false;
  }

  return textTokens.some((_, index) =>
    phraseTokens.every((token, offset) => textTokens[index + offset] === token)
  );
}

function durationInDays(amountText, unitText) {
  const amount = numberWords.has(amountText.toLowerCase())
    ? Number(numberWords.get(amountText.toLowerCase()))
    : Number(amountText);
  const unit = unitText.toLowerCase().replace(/s$/, "");

  if (!Number.isFinite(amount) || !dayFactors.has(unit)) {
    return null;
  }

  return amount * dayFactors.get(unit);
}

function findDurations(text) {
  const matches = [];
  const pattern = /\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(days?|weeks?|months?)\b/gi;
  for (const match of text.matchAll(pattern)) {
    const unit = match[2].toLowerCase().replace(/s$/, "");
    matches.push({
      text: match[0],
      days: durationInDays(match[1], unit)
    });
  }

  return matches;
}

function findMatch(claim, document) {
  if (phraseOccurs(claim.originalValue, document.excerpt)) {
    return {
      matchType: "exact",
      relationship: document.derivedFromDocumentId ? "copied_passage" : "source_record",
      matchedValue: claim.originalValue,
      confidence: 0.96,
      confidenceReasons: [
        "The reported old value appears in the passage after case, punctuation, and common number-word normalization."
      ]
    };
  }

  const reportedDays = findDurations(claim.originalValue)[0]?.days;
  if (reportedDays === undefined) {
    return null;
  }

  const durationMatch = findDurations(document.excerpt).find(
    (candidate) => Math.abs(candidate.days - reportedDays) <= 2
  );
  if (!durationMatch) {
    return null;
  }

  return {
    matchType: "semantic",
    relationship: document.derivedFromDocumentId ? "copied_passage" : "source_record",
    matchedValue: durationMatch.text,
    confidence: 0.84,
    confidenceReasons: [
      `The passage says "${durationMatch.text}" (about ${durationMatch.days} days); "${claim.originalValue}" normalizes to ${reportedDays} days using 7 days per week and 30 days per month.`,
      "This duration-equivalence rule is a demo heuristic, not a language model or calibrated probability."
    ]
  };
}

export function searchDemoDocuments(claim, documents, { isSourceReadable } = {}) {
  return documents.flatMap((document) => {
    const match = findMatch(claim, document);
    if (!match) {
      return [];
    }

    return [createCandidateEvidence({
      id: `${claim.id}:${document.id}`,
      documentId: document.id,
      documentTitle: document.title,
      sourceUrl: document.sourceUrl,
      excerpt: document.excerpt,
      observedAt: document.updatedAt,
      matchType: match.matchType,
      relationship: match.relationship,
      confidence: match.confidence,
      confidenceMethod: "rule_based_demo",
      confidenceReasons: match.confidenceReasons,
      matchedValue: match.matchedValue,
      ownerId: document.ownerId,
      ownerName: document.ownerName,
      derivedFromDocumentId: document.derivedFromDocumentId,
      derivationNote: document.derivationNote
    }, { isSourceReadable })];
  }).sort((left, right) => left.observedAt.localeCompare(right.observedAt));
}

export function buildProvenanceTimeline(candidates) {
  const orderedCandidates = [...candidates].sort((left, right) =>
    left.observedAt.localeCompare(right.observedAt)
  );
  const byDocument = new Map(orderedCandidates.map((candidate) => [candidate.documentId, candidate]));
  const items = orderedCandidates.map((candidate, index) => ({
    candidateId: candidate.id,
    documentId: candidate.documentId,
    documentTitle: candidate.documentTitle,
    sourceUrl: candidate.sourceUrl,
    observedAt: candidate.observedAt,
    excerpt: candidate.excerpt,
    confidence: candidate.confidence,
    role: index === 0 ? "earliest_located_match" : "later_match"
  }));
  const connections = [];

  for (const candidate of orderedCandidates) {
    if (!candidate.derivedFromDocumentId) {
      continue;
    }

    const source = byDocument.get(candidate.derivedFromDocumentId);
    if (!source) {
      continue;
    }

    connections.push({
      fromCandidateId: source.id,
      toCandidateId: candidate.id,
      confidence: Math.round(Math.min(source.confidence, candidate.confidence) * 0.9 * 100) / 100,
      evidence: candidate.derivationNote
    });
  }

  return {
    items,
    connections,
    caveat: "The earliest dated match is only the earliest one found in this sample. Copy links come from synthetic catalog metadata, not proof of the true origin."
  };
}
