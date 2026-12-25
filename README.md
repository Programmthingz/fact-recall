# Fact Recall

**Find the wrong fact. Trace its spread. Fix it with confidence.**

Fact Recall helps a quality team respond to a concrete, already-confirmed error in a business document. A person reports the product, wrong value, and confirmed correction; the app searches only explicitly selected local text files (or the bundled fictional demo), shows reviewable candidate evidence, and prepares suggested corrections. A human decides what to do; the app never edits source files.

## What this version does

- Import files through an explicit file picker; it does not crawl folders or discover other files.
- Support UTF-8 `.txt`, `.md`, and `.csv` only. PDFs, Office files, images, and other formats are not parsed.
- Enforce limits of 1 MiB per file, 25 files per import, 5 MiB per import, 50 selected files per session, and 10 MiB total selected-file content.
- Search selected local files, the six fictional demo records, or both. Each scan lists the exact titles in its scope and states that findings are not exhaustive.
- Report lead-time and delivery-duration claims only. The matcher requires nearby product and lead-time evidence; it checks exact normalized text and common duration formats/equivalence.
- Show candidate excerpts, match rationale, a heuristic score, and the scope searched. Those scores are not calibrated probabilities.
- Create suggested owner tasks and record demo approve/reject decisions. Decisions do not modify source files.
- Run manual read-only follow-up scans and label matches as new, still present, or reappeared.
- Show the chronological order of matches. Copy links are available only for explicit synthetic demo metadata; local file relationships are not inferred.

## Local privacy boundary

The server binds to `127.0.0.1` by default and rejects non-loopback `HOST` values; `::1` is also allowed. The browser sends selected text only to this same-device server. The app does not write imported file contents to disk, and the text and all workflow records disappear when the server stops. Original files remain unchanged.

No SharePoint, cloud service, language model, email, background watcher, or outbound transfer is used. There is no real sign-in, document-owner routing, or multi-user authorization; task decisions are a local demo action, not authentication. Treat this as a single-user prototype, not a production system. Avoid selecting sensitive files on a shared or managed machine.

## Run and try the workflow

Requires Node.js 20 or later. No third-party dependencies are needed.

```sh
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000), select local text files, enter a product and confirmed wrong/correct values, then choose the search scope. Use **Load sample case** to try the fictional AX7 demo. From the results, create suggested correction tasks, approve or reject them as the clearly labeled demo reviewer, and run a read-only follow-up scan.

Run all unit, workflow, HTTP, and benchmark regression tests:

```sh
npm test
```

Re-run the offline synthetic matcher evaluation:

```sh
npm run benchmark
```

Claims, scans, decisions, selected file text, and tasks live in process memory only. Restarting the server clears them.

## Synthetic benchmark

`test/fixtures/lead-time-benchmark.json` contains 50 manually labeled AX7 lead-time pairs: 25 positives and 25 hard negatives covering other products, other attributes, incidental durations, historical/negated values, near-but-not-equivalent durations, and missing values. The label definition is stored in the fixture. The evaluator runs both a frozen reproduction of the original excerpt-only matcher and the actual `searchDocuments` implementation.

| Matcher | TP | FP | FN | TN | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|
| Original excerpt-only baseline | 17 | 17 | 8 | 8 | 50% | 68% |
| Context-aware local matcher | 25 | 0 | 0 | 25 | 100% | 100% |

The baseline false positives were 5 cross-product matches, 6 wrong-attribute matches, and 6 unrelated, historical, or negated mentions. The baseline false negatives covered decimal, hyphenated, abbreviated, spelled-out, and fractional duration forms. These results describe only this deliberately small, hand-authored synthetic stress test; they are not market evidence, independent validation, or a prediction of performance on real business documents.

## Local API

All endpoints are served by the local Node.js process. The library listing returns filenames and sizes, not file contents.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Report local mode, limits, and disconnected integrations |
| `GET` | `/api/library` | List selected file metadata |
| `POST` | `/api/library/import` | Add selected UTF-8 text content to process memory |
| `GET` / `POST` | `/api/claims` | List or report claims |
| `GET` | `/api/claims/:id` | Read a claim, scans, timeline, tasks, and re-check records |
| `POST` | `/api/claims/:id/scans` | Search the claim's declared scope without changing source files |
| `POST` | `/api/claims/:id/tasks` | Create a suggested correction for a candidate |
| `POST` | `/api/tasks/:id/decision` | Record a local demo approve/reject decision |

## Architecture and boundary

```text
Browser file picker
  -> same-device HTTP server (127.0.0.1 or ::1)
     -> bounded in-memory selected-file library
     -> read-only context-aware matcher
     -> evidence, timeline, suggestion, and manual re-check

No disk persistence, external connector, cloud service, or outbound call
```

The current matcher is deterministic and limited to product/lead-time context and common duration formats. It does not interpret arbitrary paraphrases or establish document origin. A local file's displayed timestamp is when it was added to the current session, not a verified source modification date. The app has no authentication or production owner authorization.

Before any real multi-user deployment, the product would need a threat model, authentication, durable storage and retention controls, server-side authorization, auditability, operational safeguards, and privacy review. It must keep source access boundaries intact, avoid employee-spread attribution/monitoring, and report exact search scope and limitations.

The initial customer hypothesis remains manufacturers and technical distributors of roughly 50–500 employees, with quality management as buyer. Validate incident frequency and buyer value before expanding scope. See [PLAN.md](PLAN.md) and [ROADMAP.md](ROADMAP.md).
