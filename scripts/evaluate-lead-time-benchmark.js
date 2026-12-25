import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { searchDocuments } from "../src/search.js";

const benchmark = JSON.parse(
  readFileSync(new URL("../test/fixtures/lead-time-benchmark.json", import.meta.url), "utf8")
);

const oldNumberWords = new Map([
  ["a", "1"], ["an", "1"], ["one", "1"], ["two", "2"], ["three", "3"],
  ["four", "4"], ["five", "5"], ["six", "6"], ["seven", "7"], ["eight", "8"],
  ["nine", "9"], ["ten", "10"]
]);
const oldDayFactors = new Map([["day", 1], ["week", 7], ["month", 30]]);

function oldNormalizeText(value) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (word) =>
      oldNumberWords.get(word)
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function oldPhraseOccurs(phrase, text) {
  const phraseTokens = oldNormalizeText(phrase).split(" ").filter(Boolean);
  const textTokens = oldNormalizeText(text).split(" ").filter(Boolean);
  return phraseTokens.length > 0
    && phraseTokens.length <= textTokens.length
    && textTokens.some((_, index) =>
      phraseTokens.every((token, offset) => textTokens[index + offset] === token)
    );
}

function oldFindDurations(text) {
  const matches = [];
  const pattern = /\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(days?|weeks?|months?)\b/gi;
  for (const match of text.matchAll(pattern)) {
    const amountText = match[1].toLowerCase();
    const amount = oldNumberWords.has(amountText)
      ? Number(oldNumberWords.get(amountText))
      : Number(amountText);
    const unit = match[2].toLowerCase().replace(/s$/, "");
    matches.push({ days: amount * oldDayFactors.get(unit) });
  }
  return matches;
}

function oldMatcher(claim, document) {
  if (oldPhraseOccurs(claim.originalValue, document.text)) return true;
  const reportedDays = oldFindDurations(claim.originalValue)[0]?.days;
  if (reportedDays === undefined) return false;
  return oldFindDurations(document.text).some(
    (candidate) => Math.abs(candidate.days - reportedDays) <= 2
  );
}

function metrics(cases, predictions) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  cases.forEach((item, index) => {
    const expected = item.label === "positive";
    if (expected && predictions[index]) tp += 1;
    else if (!expected && predictions[index]) fp += 1;
    else if (expected) fn += 1;
    else tn += 1;
  });
  return {
    tp,
    fp,
    fn,
    tn,
    precision: tp + fp === 0 ? 0 : tp / (tp + fp),
    recall: tp + fn === 0 ? 0 : tp / (tp + fn)
  };
}

export function evaluateBenchmark() {
  const claimBase = benchmark.claim;
  const oldPredictions = benchmark.cases.map((item) =>
    oldMatcher({ ...claimBase }, { text: item.text })
  );
  const currentPredictions = benchmark.cases.map((item) => {
    const claim = { id: item.id, ...claimBase };
    const document = {
      id: item.id,
      title: item.title,
      sourceType: "local_file",
      sourceUrl: `local://benchmark/${item.id}`,
      ownerId: "benchmark-reviewer",
      ownerName: "Synthetic benchmark",
      updatedAt: "2026-01-01T00:00:00.000Z",
      content: item.text
    };
    return searchDocuments(claim, [document], {
      isSourceReadable: (documentId) => documentId === item.id
    }).length > 0;
  });

  return {
    benchmark,
    before: metrics(benchmark.cases, oldPredictions),
    after: metrics(benchmark.cases, currentPredictions),
    beforeFalsePositives: benchmark.cases.filter((item, index) =>
      item.label === "negative" && oldPredictions[index]
    ),
    beforeFalseNegatives: benchmark.cases.filter((item, index) =>
      item.label === "positive" && !oldPredictions[index]
    ),
    afterFalsePositives: benchmark.cases.filter((item, index) =>
      item.label === "negative" && currentPredictions[index]
    ),
    afterFalseNegatives: benchmark.cases.filter((item, index) =>
      item.label === "positive" && !currentPredictions[index]
    )
  };
}

function printReport() {
  const result = evaluateBenchmark();
  const showMetrics = (label, scores) => {
    console.log(
      `${label}: TP ${scores.tp}, FP ${scores.fp}, FN ${scores.fn}, TN ${scores.tn}; `
      + `precision ${(scores.precision * 100).toFixed(2)}%, recall ${(scores.recall * 100).toFixed(2)}%`
    );
  };
  const showCases = (label, cases) => {
    console.log(`${label}: ${cases.length === 0 ? "none" : cases.map((item) => `${item.id} (${item.category})`).join(", ")}`);
  };

  console.log(`${result.benchmark.name} — ${result.benchmark.cases.length} manually labeled synthetic pairs`);
  console.log(`Label: ${result.benchmark.labelDefinition}`);
  showMetrics("Before (frozen excerpt-only matcher)", result.before);
  showCases("Before false positives", result.beforeFalsePositives);
  showCases("Before false negatives", result.beforeFalseNegatives);
  showMetrics("After (actual context-aware product matcher)", result.after);
  showCases("After false positives", result.afterFalsePositives);
  showCases("After false negatives", result.afterFalseNegatives);
  console.log("This is a synthetic stress test, not market evidence or a SharePoint evaluation.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  printReport();
}
