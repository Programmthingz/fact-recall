import { randomUUID } from "node:crypto";
import { DomainError } from "./domain.js";

export const localImportLimits = Object.freeze({
  maxFilesPerImport: 25,
  maxFilesInSession: 50,
  maxFileBytes: 1024 * 1024,
  maxBatchBytes: 5 * 1024 * 1024,
  maxSessionBytes: 10 * 1024 * 1024,
  supportedExtensions: Object.freeze([".txt", ".md", ".csv"])
});

const extensionSet = new Set(localImportLimits.supportedExtensions);
const unsafeControlCharacters = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function getExtension(filename) {
  const lastDot = filename.lastIndexOf(".");
  return lastDot < 0 ? "" : filename.slice(lastDot).toLowerCase();
}

export function importLocalFiles(files, { existingDocuments = [], now = new Date() } = {}) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new DomainError("Select at least one local text file to import.");
  }
  if (files.length > localImportLimits.maxFilesPerImport) {
    throw new DomainError(
      `Select no more than ${localImportLimits.maxFilesPerImport} files per import.`,
      "TOO_MANY_FILES"
    );
  }

  const existingLocalFiles = existingDocuments.filter((document) => document.sourceType === "local_file");
  if (existingLocalFiles.length + files.length > localImportLimits.maxFilesInSession) {
    throw new DomainError(
      `This session can hold at most ${localImportLimits.maxFilesInSession} selected files.`,
      "LIBRARY_LIMIT"
    );
  }

  let batchBytes = 0;
  const existingSessionBytes = existingLocalFiles.reduce((total, document) => {
    if (!Number.isSafeInteger(document.sizeBytes) || document.sizeBytes < 0) {
      throw new DomainError("Existing local file size metadata is invalid.", "INVALID_LIBRARY");
    }
    return total + document.sizeBytes;
  }, 0);
  const sessionBytes = [];

  const documents = files.map((file) => {
    if (!file || typeof file !== "object" || Array.isArray(file)) {
      throw new DomainError("Each selected file must include a filename and UTF-8 text.");
    }

    const name = file.name;
    if (
      typeof name !== "string"
      || name.trim() === ""
      || name.length > 255
      || /[\\/\u0000-\u001f\u007f]/.test(name)
    ) {
      throw new DomainError("A selected file has an invalid filename.");
    }

    const extension = getExtension(name);
    if (!extensionSet.has(extension)) {
      throw new DomainError(
        `${name}: unsupported file type. Supported formats are .txt, .md, and .csv (UTF-8).`,
        "UNSUPPORTED_FILE_TYPE"
      );
    }
    if (typeof file.content !== "string") {
      throw new DomainError(`${name}: could not decode as UTF-8 text. Re-save it as UTF-8 and retry.`);
    }

    const content = file.content.replace(/^\uFEFF/, "");
    if (content.trim() === "") {
      throw new DomainError(`${name}: empty files cannot be imported.`);
    }
    if (unsafeControlCharacters.test(content)) {
      throw new DomainError(`${name}: binary or unsupported control characters were found.`);
    }

    const sizeBytes = Buffer.byteLength(content, "utf8");
    if (sizeBytes > localImportLimits.maxFileBytes) {
      throw new DomainError(
        `${name}: file is larger than the ${localImportLimits.maxFileBytes / 1024 / 1024} MiB per-file limit.`,
        "FILE_TOO_LARGE"
      );
    }

    batchBytes += sizeBytes;
    if (batchBytes > localImportLimits.maxBatchBytes) {
      throw new DomainError(
        `Selected files exceed the ${localImportLimits.maxBatchBytes / 1024 / 1024} MiB per-import limit.`,
        "BATCH_TOO_LARGE"
      );
    }
    sessionBytes.push(sizeBytes);

    const id = randomUUID();
    return {
      id,
      title: name.trim(),
      sourceType: "local_file",
      sourceUrl: `local://fact-recall/selected/${id}`,
      content,
      sizeBytes,
      updatedAt: new Date(now).toISOString(),
      ownerId: "local-reviewer",
      ownerName: "Local reviewer (demo only)",
      derivedFromDocumentId: null,
      derivationNote: null
    };
  });

  if (existingSessionBytes + sessionBytes.reduce((total, size) => total + size, 0) > localImportLimits.maxSessionBytes) {
    throw new DomainError(
      `Selected files exceed the ${localImportLimits.maxSessionBytes / 1024 / 1024} MiB per-session import limit.`,
      "SESSION_TOO_LARGE"
    );
  }

  return documents;
}
