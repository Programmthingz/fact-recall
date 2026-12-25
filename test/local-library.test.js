import test from "node:test";
import assert from "node:assert/strict";
import { importLocalFiles, localImportLimits } from "../src/local-library.js";

test("imports bounded UTF-8 text files into in-memory metadata records", () => {
  const [file] = importLocalFiles(
    [{ name: "AX7-notes.md", content: "AX7 lead time: 4 weeks." }],
    { now: new Date("2026-02-01T10:00:00.000Z") }
  );

  assert.equal(file.title, "AX7-notes.md");
  assert.equal(file.sourceType, "local_file");
  assert.equal(file.content, "AX7 lead time: 4 weeks.");
  assert.equal(file.updatedAt, "2026-02-01T10:00:00.000Z");
  assert.match(file.sourceUrl, /^local:\/\//);
});

test("reports unsupported, corrupt, empty, and oversized file errors", () => {
  assert.throws(
    () => importLocalFiles([{ name: "spec.pdf", content: "not parsed" }]),
    { code: "UNSUPPORTED_FILE_TYPE" }
  );
  assert.throws(
    () => importLocalFiles([{ name: "binary.txt", content: "bad\u0000text" }]),
    /binary or unsupported control characters/
  );
  assert.throws(
    () => importLocalFiles([{ name: "empty.txt", content: " \r\n " }]),
    /empty files/
  );
  assert.throws(
    () => importLocalFiles([{
      name: "large.txt",
      content: "x".repeat(localImportLimits.maxFileBytes + 1)
    }]),
    { code: "FILE_TOO_LARGE" }
  );
});

test("enforces file count, batch, and per-session import limits", () => {
  const tooManyFiles = Array.from(
    { length: localImportLimits.maxFilesPerImport + 1 },
    (_, index) => ({ name: `file-${index}.txt`, content: "x" })
  );
  assert.throws(() => importLocalFiles(tooManyFiles), { code: "TOO_MANY_FILES" });

  const tooManyBytes = Array.from({ length: 6 }, (_, index) => ({
    name: `batch-${index}.txt`,
    content: "x".repeat(900 * 1024)
  }));
  assert.throws(() => importLocalFiles(tooManyBytes), { code: "BATCH_TOO_LARGE" });

  const existingDocuments = Array.from({ length: 50 }, (_, index) => ({
    id: `existing-${index}`,
    sourceType: "local_file",
    sizeBytes: 1
  }));
  assert.throws(
    () => importLocalFiles([{ name: "one.txt", content: "x" }], { existingDocuments }),
    { code: "LIBRARY_LIMIT" }
  );

  assert.throws(
    () => importLocalFiles(
      [{ name: "one.txt", content: "x" }],
      {
        existingDocuments: [{
          sourceType: "local_file",
          sizeBytes: localImportLimits.maxSessionBytes
        }]
      }
    ),
    { code: "SESSION_TOO_LARGE" }
  );
});
