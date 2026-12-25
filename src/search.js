import { createCandidateEvidence } from "./domain.js";

const numberWords = new Map([
  ["a", 1],
  ["an", 1],
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
  ["eleven", 11],
  ["twelve", 12],
  ["thirteen", 13],
  ["fourteen", 14],
  ["fifteen", 15],
  ["sixteen", 16],
  ["seventeen", 17],
  ["eighteen", 18],
  ["nineteen", 19],
  ["twenty", 20],
  ["thirty", 30],
  ["forty", 40],
  ["fifty", 50],
  ["sixty", 60],
  ["seventy", 70],
  ["eighty", 80],
  ["ninety", 90]
]);

const durationUnits = new Map([
  ["d", 1], ["day", 1], ["days", 1],
  ["wk", 7], ["wks", 7], ["w", 7], ["week", 7], ["weeks", 7],
  ["mo", 30], ["mos", 30], ["month", 30], ["months", 30]
]);

const attributePhrases = [
  "lead time",
  "delivery time",
  "delivery",
  "dispatch",
  "shipment",
  "shipping",
  "turnaround",
  "transit time"
];

const staleOrNegatedPhrases = [
  "prior",
  "previous",
  "formerly",
  "former",
  "historical",
  "obsolete",
  "outdated",
  "superseded",
  "replaced",
  "used to",
  "no longer",
  "not",
  "was"
];

const genericProductWords = new Set(["product", "model", "item", "sku", "part", "number", "no"]);
const maxContextTokenGap = 6;

function lex(text) {
  const tokens = [];
  const matches = text.matchAll(/\p{L}+\p{N}[\p{L}\p{N}]*|\p{N}+\s+\p{N}+\/\p{N}+|\p{N}+\/\p{N}+|\p{N}+(?:[.,]\p{N}+)?\p{L}+|\p{N}+(?:[.,]\p{N}+)?|\p{L}+/giu);

  for (const match of matches) {
    const raw = match[0].normalize("NFKC").toLowerCase();
    const start = match.index;
    const end = start + match[0].length;
    const attachedDuration = raw.match(/^(\d+(?:[.,]\d+)?)(d|day|days|w|wk|wks|week|weeks|mo|mos|month|months)$/);
    if (attachedDuration) {
      tokens.push({
        value: raw,
        start,
        end,
        amount: Number(attachedDuration[1].replace(",", ".")),
        unit: durationUnits.get(attachedDuration[2])
      });
      continue;
    }

    let value = raw;
    const mixedFraction = raw.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    const fraction = raw.match(/^(\d+)\/(\d+)$/);
    if (mixedFraction && Number(mixedFraction[3]) !== 0) {
      value = String(Number(mixedFraction[1]) + Number(mixedFraction[2]) / Number(mixedFraction[3]));
    } else if (fraction && Number(fraction[2]) !== 0) {
      value = String(Number(fraction[1]) / Number(fraction[2]));
    } else if (/^\d+(?:[.,]\d+)?$/.test(value)) {
      value = String(Number(value.replace(",", ".")));
    } else if (numberWords.has(value)) {
      value = String(numberWords.get(value));
    }
    tokens.push({ value, start, end });
  }

  for (let index = 0; index < tokens.length - 1; index += 1) {
    const tens = Number(tokens[index].value);
    const ones = Number(tokens[index + 1].value);
    if (tens >= 20 && tens % 10 === 0 && ones >= 1 && ones <= 9) {
      tokens[index].value = String(tens + ones);
      tokens[index].end = tokens[index + 1].end;
      tokens.splice(index + 1, 1);
    }
  }
  return tokens;
}

function findPhraseSpans(tokens, phraseTokens) {
  if (phraseTokens.length === 0 || tokens.length < phraseTokens.length) return [];
  const spans = [];
  for (let startIndex = 0; startIndex <= tokens.length - phraseTokens.length; startIndex += 1) {
    if (phraseTokens.every((value, offset) => tokens[startIndex + offset].value === value)) {
      spans.push({
        startIndex,
        endIndex: startIndex + phraseTokens.length - 1,
        start: tokens[startIndex].start,
        end: tokens[startIndex + phraseTokens.length - 1].end
      });
    }
  }
  return spans;
}

function findDurationMentions(text) {
  const tokens = lex(text);
  const mentions = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (Number.isFinite(token.amount) && Number.isFinite(token.unit)) {
      mentions.push({
        days: token.amount * token.unit,
        startIndex: index,
        endIndex: index,
        start: token.start,
        end: token.end
      });
      continue;
    }

    const amount = Number(token.value);
    const unit = durationUnits.get(tokens[index + 1]?.value);
    if (Number.isFinite(amount) && unit) {
      mentions.push({
        days: amount * unit,
        startIndex: index,
        endIndex: index + 1,
        start: token.start,
        end: tokens[index + 1].end
      });
      index += 1;
    }
  }
  return mentions;
}

function splitClauses(text) {
  return text
    .split(/;|\r?\n+|(?<=[.!?])\s+/)
    .map((clause) => clause.trim())
    .filter(Boolean);
}

function claimValueMatches(claim, clause) {
  const clauseTokens = lex(clause);
  const valueTokens = lex(claim.originalValue).map((token) => token.value);
  const matches = findPhraseSpans(clauseTokens, valueTokens).map((span) => ({
    ...span,
    matchType: "exact"
  }));
  const claimDurations = findDurationMentions(claim.originalValue);
  const isRange = /\d\s*(?:-|–|—|to)\s*\d/i.test(claim.originalValue);

  if (claimDurations.length === 1 && !isRange) {
    for (const mention of findDurationMentions(clause)) {
      if (Math.abs(mention.days - claimDurations[0].days) <= 2) {
        const duplicate = matches.some((match) => match.start === mention.start && match.end === mention.end);
        if (!duplicate) matches.push({ ...mention, matchType: "normalized" });
      }
    }
  }
  return matches;
}

function productTerms(product) {
  return lex(product)
    .map((token) => token.value)
    .filter((token) => !genericProductWords.has(token));
}

function attributeDistance(clause, valueMatch) {
  const tokens = lex(clause);
  const attributeSpans = attributePhrases.flatMap((phrase) =>
    findPhraseSpans(tokens, lex(phrase).map((token) => token.value))
  );
  if (attributeSpans.length === 0) return Infinity;
  return Math.min(...attributeSpans.map((span) => tokenGap(span, valueMatch)));
}

function tokenGap(left, right) {
  if (left.endIndex < right.startIndex) return right.startIndex - left.endIndex - 1;
  if (right.endIndex < left.startIndex) return left.startIndex - right.endIndex - 1;
  return 0;
}

function isStaleOrNegated(clause, valueMatch) {
  const tokens = lex(clause);
  return staleOrNegatedPhrases.some((phrase) =>
    findPhraseSpans(tokens, lex(phrase).map((token) => token.value))
      .some((span) => tokenGap(span, valueMatch) <= 4)
  );
}

function productDistance(clause, terms, valueMatch) {
  if (terms.length === 0) return Infinity;
  const tokens = lex(clause);
  const spans = findPhraseSpans(tokens, terms);
  if (spans.length === 0) return Infinity;
  return Math.min(...spans.map((span) => tokenGap(span, valueMatch)));
}

function containsCompetingProduct(clause, terms, valueMatch) {
  const tokens = lex(clause);
  const expected = new Set(terms);
  return tokens.some((token, index) => {
    if (!/^[a-z]{1,8}\d+[a-z0-9]*$/.test(token.value) || expected.has(token.value)) return false;
    const distance = Math.min(
      Math.abs(index - valueMatch.startIndex),
      Math.abs(index - valueMatch.endIndex)
    );
    return distance <= maxContextTokenGap;
  });
}

function isSupportedContext(claim, document, clause, valueMatch) {
  const terms = productTerms(claim.product);
  if (terms.length === 0) return null;

  const titleTokens = lex(document.title);
  const titleHasProduct = findPhraseSpans(titleTokens, terms).length > 0;
  const bodyProductDistance = productDistance(clause, terms, valueMatch);
  const productSupported = bodyProductDistance <= maxContextTokenGap || titleHasProduct;
  const attributeGap = attributeDistance(clause, valueMatch);
  const attributeSupported = Number.isFinite(attributeGap) && attributeGap <= maxContextTokenGap;

  if (!productSupported || !attributeSupported || containsCompetingProduct(clause, terms, valueMatch)) {
    return null;
  }
  if (isStaleOrNegated(clause, valueMatch)) return null;

  const durationMentions = findDurationMentions(clause);
  const matchingDuration = durationMentions.find(
    (mention) => mention.startIndex === valueMatch.startIndex && mention.endIndex === valueMatch.endIndex
  );
  if (matchingDuration) {
    const claimedDays = findDurationMentions(claim.originalValue)[0]?.days;
    const competingNearerOrTied = durationMentions.some((mention) => {
      if (mention === matchingDuration) return false;
      const gap = attributeDistance(clause, mention);
      return gap <= attributeGap && Math.abs(mention.days - claimedDays) > 2;
    });
    if (competingNearerOrTied) return null;
  }

  return {
    productEvidence: titleHasProduct
      ? `Product "${claim.product}" is present in the document title.`
      : `Product "${claim.product}" appears near the matched duration.`,
    attributeEvidence: `Lead-time wording appears ${attributeGap} token(s) from the matched duration.`
  };
}

function findSupportedValue(claim, document, text) {
  for (const clause of splitClauses(text)) {
    const valueMatches = claimValueMatches(claim, clause)
      .sort((left, right) => left.start - right.start);
    for (const valueMatch of valueMatches) {
      const context = isSupportedContext(claim, document, clause, valueMatch);
      if (context) return { clause, valueMatch, context };
    }
  }
  return null;
}

export function searchDocuments(
  claim,
  documents,
  { now = new Date(), isSourceReadable } = {}
) {
  const candidates = [];
  for (const document of documents) {
    const text = document.content ?? document.excerpt ?? "";
    const found = findSupportedValue(claim, document, text);
    if (!found) continue;

    const exact = found.valueMatch.matchType === "exact";
    const confidence = exact ? 0.96 : 0.84;
    const relationship = document.derivedFromDocumentId
      ? "copied_passage"
      : "source_record";
    const start = Math.max(0, found.valueMatch.start - 72);
    const end = Math.min(found.clause.length, found.valueMatch.end + 88);
    const excerpt = found.clause.slice(start, end).trim();

    candidates.push(createCandidateEvidence({
      id: `${claim.id}:${document.id}`,
      documentId: document.id,
      documentTitle: document.title,
      sourceUrl: document.sourceUrl,
      ownerId: document.ownerId,
      ownerName: document.ownerName,
      matchedValue: found.clause.slice(found.valueMatch.start, found.valueMatch.end),
      excerpt,
      observedAt: document.updatedAt,
      matchType: exact ? "exact" : "semantic",
      confidence,
      confidenceMethod: exact
        ? "Context-checked exact phrase and lead-time normalization"
        : "Context-checked duration equivalence within two days",
      confidenceReasons: [
        exact
          ? "The reported duration appears as an exact normalized phrase."
          : "The candidate duration is equivalent within the documented two-day tolerance.",
        found.context.productEvidence,
        found.context.attributeEvidence,
        "Only read-only text from the current search scope was considered."
      ],
      relationship,
      derivedFromDocumentId: document.derivedFromDocumentId ?? null,
      derivationNote: document.derivationNote ?? null
    }, { now, isSourceReadable }));
  }
  return candidates.sort((left, right) => right.confidence - left.confidence);
}

export function searchDemoDocuments(claim, documents, options) {
  return searchDocuments(
    claim,
    documents.filter((document) => document.sourceType !== "local_file"),
    options
  );
}

export function searchLocalDocuments(claim, documents, options) {
  return searchDocuments(
    claim,
    documents.filter((document) => document.sourceType === "local_file"),
    options
  );
}

export function buildProvenanceTimeline(evidence) {
  const orderedCandidates = [...evidence].sort((left, right) =>
    left.observedAt.localeCompare(right.observedAt)
  );
  const byDocument = new Map(orderedCandidates.map((candidate) => [candidate.documentId, candidate]));
  const items = orderedCandidates.map((candidate, index) => ({
    candidateId: candidate.id,
    documentId: candidate.documentId,
    documentTitle: candidate.documentTitle,
    sourceUrl: candidate.sourceUrl,
    observedAt: candidate.observedAt,
    sourceType: candidate.sourceType,
    excerpt: candidate.excerpt,
    confidence: candidate.confidence,
    role: index === 0 ? "earliest_located_match" : "later_match"
  }));
  const connections = [];

  for (const candidate of orderedCandidates) {
    if (!candidate.derivedFromDocumentId) continue;
    const source = byDocument.get(candidate.derivedFromDocumentId);
    if (!source) continue;
    connections.push({
      fromCandidateId: source.id,
      toCandidateId: candidate.id,
      confidence: Math.round(Math.min(source.confidence, candidate.confidence) * 0.9 * 100) / 100,
      evidence: candidate.derivationNote ?? "Explicit catalog metadata links these records."
    });
  }

  return {
    items,
    connections,
    caveat: "This order reflects available timestamps only; for local files the date is when the file was added to this session, not a verified source modification date. Copy links use explicit sample metadata; local file relationships are not inferred."
  };
}
