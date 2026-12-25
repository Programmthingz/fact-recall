# Roadmap

Phases are evidence-gated; no calendar delivery promises are implied.

## 0. Local-first end-to-end v1 — implemented

- Import explicitly selected UTF-8 `.txt`, `.md`, and `.csv` files with server-enforced size/count limits.
- Search local files, fictional demo records, or both; show exact searched scope and limitations.
- Report product-specific lead-time errors and use context-aware exact/duration matching.
- Preserve candidate excerpts and chronological evidence without inferring local-file copy relationships.
- Create local demo correction tasks; record approve/reject decisions without modifying source files.
- Run manual read-only follow-up scans and distinguish new, persistent, and reappearing matches.
- Maintain a reproducible 50-pair synthetic benchmark for hard negatives and duration variants.

## 1. Local usability and validation — next

- Validate the workflow with quality teams and measure incident frequency and buyer value.
- Review matching misses/false alarms on a consented, manually labeled local corpus; do not broaden supported claims without evidence.
- Improve local file removal and verified source-date handling.
- Test file size, text encoding, and UI behavior across supported operating systems.

**Exit condition:** users can reliably review the searched scope and evidence, and measured local-corpus quality supports the workflow.

## 2. Multi-user readiness — not started

- Complete a threat model and security/privacy review.
- Design authentication, authorization, retention/deletion, auditability, durable storage, and operational safeguards.
- Ensure deployment cannot expose selected data or evidence outside the intended user boundary.
- Continue to exclude employee attribution/monitoring and automatic source edits.

**Exit condition:** multi-user security and privacy controls are reviewed and verified before business data is used.

## Explicitly out of scope

SharePoint or other connectors, cloud services, language models, email, automatic error detection, automatic document edits, employee-spread attribution, and employee monitoring. Reconsidering any excluded capability requires a separate product decision and security/privacy review.
