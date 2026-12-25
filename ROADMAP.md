# Roadmap

This is a sequence of evidence-gated phases, not a delivery-date commitment.

## 0. Product and technical foundation — started

- Name and scope the product: Fact Recall, initiated by a user-reported wrong fact.
- Establish domain concepts and a runnable local prototype.
- Keep external integrations, storage, and document changes explicitly disabled.
- Validate the problem and incident frequency with quality teams at target manufacturers and technical distributors.

## 1. Secure SharePoint discovery

- Select hosting, identity, and tenant-consent model.
- Add sign-in and read-only SharePoint search using delegated permissions.
- Restrict candidate content and source metadata to what the signed-in user can access.
- Show searched locations, date range, limitations, and per-match confidence.
- Support exact matches for prices, lead times, and technical specifications.

**Exit condition:** security tests demonstrate that a user's search and results cannot cross their SharePoint access boundary.

## 2. Evidence and owner review

- Add semantic/reworded candidate matching with inspectable source evidence.
- Build an ordered provenance timeline from copied passages, links, and document dates; label uncertain connections.
- Route a proposed correction to the responsible document owner.
- Record approve or dismiss decisions; keep document writes disabled until separately designed and authorized.

**Exit condition:** a pilot user can inspect why each occurrence was suggested and an owner can explicitly decide what to do.

## 3. Read-only reappearance checks and pilot evaluation

- Recheck agreed, permission-scoped sources for a previously reported wrong value.
- Show when and where each reappearance was observed, with confidence and search scope.
- Evaluate quality-team usefulness, incident frequency, operational burden, privacy impact, and willingness to pay.

**Exit condition:** pilot evidence supports a sustainable use case and privacy/security stakeholders approve the operating model.

## Explicit non-goals for this roadmap

No automatic error detection, automatic document edits, email, non-SharePoint connectors in the first version, employee-spread attribution, or employee monitoring.
