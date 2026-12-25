# Implementation plan

## Goal

Build a narrowly scoped first version of Fact Recall: a quality user reports a known wrong fact, finds likely occurrences in SharePoint, reviews provenance and confidence, and asks document owners to approve corrections.

## Sequence

1. **Foundation (repository state):** establish the product scope, local runnable shell, domain vocabulary, and focused tests. Keep all integrations visibly unconfigured.
2. **Identity and source boundary:** choose the hosting and identity model; implement sign-in and delegated, permission-scoped, read-only SharePoint search. Verify that search results and snippets cannot reveal content outside the caller's access.
3. **Evidence and recall:** implement exact-value retrieval, then semantic candidate matching; store source links, dates, relevant passages, relationship type, and per-candidate confidence. Display actual search scope and limitations.
4. **Review workflow:** map document ownership, create proposed correction tasks, and require an authorized human approval before any downstream action. Initially treat approval as a recorded decision, not an automatic document write.
5. **Reappearance monitoring:** define a limited follow-up check against approved claims and report matches with source and confidence. Keep it read-only and make monitoring scope visible.
6. **Pilot readiness:** threat-model access control and data retention, assess privacy/works-council needs, and validate incident frequency and buyer value with design partners before production use.

## Acceptance criteria for a first pilot

- Users can only search and see content they can already access in SharePoint.
- Every displayed candidate has a source reference, observed date where available, match type, and its own confidence.
- The UI states what was searched and what was not; it never promises exhaustive discovery.
- A correction remains a suggestion until the responsible owner explicitly approves it.
- The product does not attribute spread to employees or make automatic edits, send email, or detect errors without a user report.
- Authentication, durable storage, auditability, retention, operational monitoring, and security review are implemented before handling real company data.

## Current foundation

The local Node.js prototype supports claim entry and in-memory listing. Tests exercise evidence permission-check behavior and owner-only approval as domain seams. All connector, identity, matching, timeline, approval UI, persistence, and monitoring integrations remain future work.
