import test from "node:test";
import assert from "node:assert/strict";
import { evaluateBenchmark } from "../scripts/evaluate-lead-time-benchmark.js";

test("the labeled lead-time corpus reproduces the old baseline and exercises context filtering", () => {
  const result = evaluateBenchmark();
  assert.equal(result.benchmark.cases.length, 50);
  assert.equal(result.benchmark.cases.filter((item) => item.label === "positive").length, 25);
  assert.equal(result.benchmark.cases.filter((item) => item.label === "negative").length, 25);

  assert.deepEqual(result.before, {
    tp: 17,
    fp: 17,
    fn: 8,
    tn: 8,
    precision: 0.5,
    recall: 0.68
  });
  assert.deepEqual(result.after, {
    tp: 25,
    fp: 0,
    fn: 0,
    tn: 25,
    precision: 1,
    recall: 1
  });
});
