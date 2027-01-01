# Implementation plan

## Product goal

Help a quality team respond to a person-reported wrong lead-time or delivery-duration claim by finding likely occurrences in explicitly selected local text files, preserving evidence, and preparing suggested corrections. Every source stays read-only; a human reviews each suggestion.

## Delivered in this repository

- **Selectable source framework:** a provider contract and registry expose readiness, source document listing, and claim search for local files, synthetic demo, and SharePoint.
- **Local-first workflow:** Node.js server and browser UI with an explicit file picker, local/SharePoint/demo/combined source choices, and in-memory claims, scans, tasks, decisions, and manual re-checks.
- **Explicit SharePoint boundary:** a non-functional provider reports missing configuration or pending connector implementation. The API rejects SharePoint claims with a clear unavailable error; no tenant call or local fallback occurs.
- **Bounded ingestion:** UTF-8 `.txt`, `.md`, and `.csv` only; no folder crawling, PDF/Office parsing, disk persistence, or network connector. File, batch, and session caps are enforced in the server.
- **Local removal:** users can remove an imported file, which also clears its in-memory excerpt evidence, timeline items, and associated demo tasks. Scan history notes that the source was later removed.
- **Lead-time domain:** claims include product identity, lead-time attribute, wrong/corrected values, and declared search scope.
- **Context-aware matching:** exact and duration-equivalent values are accepted only with nearby product and lead-time evidence. Cross-product, unrelated-attribute, competing, historical, and negated occurrences are filtered by explicit deterministic rules.
- **Search transparency:** every scan lists exactly which selected files/demo records were searched and reports limits. Excerpts are evidence to review, not proof of origin.
- **Human review and monitoring:** tasks are local suggestions for a demo reviewer; approval/rejection never edits a source. Follow-up scans are manual and read-only.
- **Synthetic regression corpus:** 50 manually labeled claim/document pairs, a frozen implementation of the original excerpt-only matcher, and an evaluator that calls the real context-aware matcher.

## Offline benchmark result

The fixture's positive label means the passage makes a current, non-negated lead-time/delivery statement about the same product and is within two days of 4 weeks (28 days). The baseline produced 17 TP / 17 FP / 8 FN / 8 TN (50% precision, 68% recall). The context-aware matcher produced 25 TP / 0 FP / 0 FN / 25 TN (100% precision, 100% recall) on this corpus. The 17 baseline false positives were 5 cross-product, 6 wrong-attribute, and 6 unrelated, historical, or negated matches; its 8 false negatives were decimal, hyphenated, abbreviated, spelling, and fractional forms.

This is a hand-authored synthetic stress test, not independent evidence about real documents, market demand, or SharePoint. The benchmark is small and intentionally aligned to the stated edge cases; its scores must not be presented as production accuracy.

## Remaining work before broader use

1. **Implement SharePoint:** provision an Entra application, implement delegated sign-in and Microsoft Graph read/search through the provider contract, and preserve the signed-in user's existing access rules. `.env.example` contains identifiers only and is not an active integration.
2. **Validate with users:** evaluate whether quality teams can reliably identify the product, wrong value, and correction, and whether incident frequency justifies the workflow.
3. **Measure on reviewed documents:** build a permissioned, privacy-reviewed test set with document owners; measure precision and recall across real phrasing before expanding matching behavior.
4. **Improve local operations:** display source timestamps only when verified and validate large/malformed text handling across supported operating systems.
5. **Protect deployment:** add a threat model, authenticated access, authorization, retention and deletion controls, auditability, and security/privacy review before any multi-user use.
6. **Improve evidence quality:** distinguish observed text, trusted dates, explicit source relationships, and inference; do not infer local-file origin from chronology.

## Acceptance criteria for this local v1

- Only user-selected local files are ingested in local mode; the app does not discover folders or send content to an external service.
- Source selection never silently changes providers. An unavailable SharePoint selection fails explicitly instead of searching local files.
- Supported formats and size/count limits are enforced server-side with clear errors.
- Scans use the user-declared scope and list the exact files/records searched.
- A candidate needs product and lead-time context and shows its excerpt, match rule, heuristic score, and limitations.
- Source files remain unchanged; approval/rejection only records a local demo decision.
- Follow-up scans are manual and read-only; no background watcher is implied.
- The app binds only to loopback and keeps imported content/workflow state in process memory.

## Explicit non-goals

No live SharePoint connector yet, other connectors, cloud services, language model, email, automatic error detection, automatic source edits, employee-spread attribution, or employee monitoring.
