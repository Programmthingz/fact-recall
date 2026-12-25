# Roadmap

Phases are evidence-gated; no calendar delivery promises are implied.

## 0. Local end-to-end demo — complete

- Report a known wrong claim and corrected value.
- Search a fixed set of fictional sample documents for exact and equivalent-duration values.
- Display source passages, per-result heuristic confidence, and complete searched scope.
- Show catalog-provided copy links in a cautious provenance timeline.
- Create suggested owner tasks; allow demo approve/reject decisions without source edits.
- Run manual read-only scans and distinguish new, still-present, and reappeared results.

## 1. Secure SharePoint discovery — not connected

- Choose hosting, identity, and tenant-consent design.
- Add sign-in and delegated, read-only SharePoint search.
- Prove that results, snippets, links, and dates remain within caller permissions.
- Expose the exact locations and filters searched and the limits of each query.

**Exit condition:** security tests show users cannot discover or view content outside their existing source access.

## 2. Evidence and owner review — synthetic only today

- Validate matching rules against reviewed real-world examples before expanding coverage.
- Build provenance from verified source links, dates, and copy evidence; label inferred connections and uncertainty.
- Map real document owners and enforce approval permissions in the backend.
- Persist correction suggestions and audit approve/reject decisions; keep actual document writes out of scope unless separately authorized and designed.

**Exit condition:** a pilot user can inspect why each occurrence was suggested and a verified document owner can decide what to do.

## 3. Read-only follow-up and pilot evaluation — manual demo only today

- Continue with bounded, permission-scoped re-checks; show whether old values are new, persistent, or reappearing.
- Add production scheduling only if customers and privacy/security reviewers approve the scope and operating model.
- Evaluate quality-team utility, incident frequency, operational burden, privacy impact, and willingness to pay.

**Exit condition:** pilot evidence supports a sustainable use case and stakeholders approve production operations.

## 4. Production readiness — not started

- Implement identity, persistence, auditability, retention, observability, backup/recovery, and deployment safeguards.
- Complete security, privacy, and works-council reviews (particularly for Germany).
- Pilot only after access-control tests and customer validation pass.

## Out of scope

Automatic error detection, automatic document edits, email, non-SharePoint connectors in the first version, employee-spread attribution, and employee monitoring.
