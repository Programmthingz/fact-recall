# Implementation plan

## Product goal

Help quality teams respond to a person-reported wrong price, lead time, or technical specification by finding likely occurrences in business documents, preserving source evidence, and routing suggestions to document owners. A human decides what to do; the product does not silently edit sources.

## Delivered in this repository

- **Local runnable workflow:** Node.js server, browser UI, and in-memory records for claims, scans, correction tasks, decisions, and manual re-checks.
- **Bounded corpus:** six fictional documents with fictional owners and explicit sample copy relationships; no tenant or external source is queried.
- **Transparent matching:** normalized exact matches and a narrow duration-equivalence rule, with candidate-specific evidence and heuristic confidence.
- **Provenance:** chronological candidate view plus catalog-supplied copy links, labeled as clues rather than proof of origin.
- **Human review:** sample owner can approve or reject a proposed change; both decisions leave source content untouched.
- **Follow-up:** a user-triggered read-only scan tracks new, still-present, and reappeared candidate documents.
- **Validation:** unit/workflow and HTTP tests cover matching, scope, task decisions, and unchanged sample sources.

## Remaining work before a real pilot

1. **Identity and source boundary:** select hosting and sign-in; integrate delegated, read-only SharePoint search. Verify search scopes and excerpts cannot cross the signed-in user's existing access boundary.
2. **Real matching:** expand beyond exact strings and duration conversions only with reviewed test examples, measurable precision/recall, explainable evidence, and honest per-result confidence.
3. **Provenance quality:** connect only verifiable source links, dates, and copy evidence; distinguish observed facts from inferred relationships.
4. **Owner workflow:** map real document ownership and enforce owner authorization server-side; persist decisions and an audit history.
5. **Re-check operations:** add a deliberate read-only schedule or user-triggered check with bounded scope and visible status. Do not imply monitoring is running unless it is.
6. **Pilot readiness:** design data retention, access reviews, operational monitoring, backup/recovery, and deployment security; assess privacy and works-council requirements; validate incident frequency and buyer value.

## First pilot acceptance criteria

- Search is permission-scoped to the current user's accessible SharePoint sources.
- Every result includes the source reference, relevant excerpt, observed date where available, match reason, and its own confidence.
- Users can inspect the searched locations and limitations; the product never promises exhaustive discovery.
- A correction remains a suggestion until the responsible owner explicitly approves it.
- Re-checks are read-only and report each old-value match with its source and scope.
- Authentication, durable storage, auditability, retention, and security/privacy review are complete before real business data is used.

## Explicit non-goals

No automatic error detection, automatic source edits, email, additional connectors in the first version, employee-spread attribution, or employee monitoring.
