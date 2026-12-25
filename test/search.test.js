import test from "node:test";
import assert from "node:assert/strict";
import { searchDocuments } from "../src/search.js";

const claim = {
  id: "claim-ax7",
  product: "AX7",
  attribute: "lead_time",
  originalValue: "4 weeks"
};

function document(content, { title = "AX7 notes", id = "doc-1" } = {}) {
  return {
    id,
    title,
    sourceType: "local_file",
    sourceUrl: `local://fact-recall/selected/${id}`,
    ownerId: "local-reviewer",
    ownerName: "Local reviewer (demo only)",
    updatedAt: "2026-02-01T10:00:00.000Z",
    content
  };
}

function search(content, options) {
  return searchDocuments(claim, [document(content, options)], {
    isSourceReadable: (documentId) => documentId === "doc-1"
  });
}

test("matches equivalent lead-time wording only with nearby product and attribute context", () => {
  const exact = search("AX7 lead time: four weeks after order approval.");
  assert.equal(exact.length, 1);
  assert.equal(exact[0].matchType, "exact");
  assert.equal(exact[0].confidence, 0.96);

  const equivalent = search("AX7 standard delivery is 28 days after a confirmed order.");
  assert.equal(equivalent.length, 1);
  assert.equal(equivalent[0].matchType, "semantic");
  assert.equal(equivalent[0].matchedValue, "28 days");
});

test("rejects cross-product, wrong-attribute, unrelated, and competing durations", () => {
  assert.equal(search("QY9 lead time: 4 weeks.").length, 0);
  assert.equal(search("AX7 warranty lasts 4 weeks.").length, 0);
  assert.equal(search("Warranty lasts 4 weeks. AX7 lead time is 6 weeks.").length, 0);
  assert.equal(search("AX7 lead time is 2 days, while setup takes 4 weeks.").length, 0);
});

test("normalizes exact durations while rejecting near-but-not-equivalent durations", () => {
  assert.equal(search("AX7 lead time: 30 days.")[0].matchType, "semantic");
  assert.equal(search("AX7 lead time: 25 days.").length, 0);
  assert.equal(search("AX7 lead time: 4.0 weeks.")[0].matchType, "exact");
  assert.equal(search("AX7 lead time: 27 3/7 days.")[0].matchType, "semantic");
});

test("allows product context in a filename-like title but requires the claim attribute in text", () => {
  const result = search("Lead time: 4 weeks after order approval.", { title: "AX7.md" });
  assert.equal(result.length, 1);
  assert.equal(search("Delivery: 4 weeks.", { title: "AX7.md" }).length, 1);
  assert.equal(search("Warranty: 4 weeks.", { title: "AX7.md" }).length, 0);
});
