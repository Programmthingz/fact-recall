# Fact Recall

**Find the wrong fact. Trace its spread. Fix it with confidence.**

Fact Recall helps quality teams respond to a known incorrect fact in a business document. A user reports the wrong value and its correction; the product is intended to find matching or reworded occurrences, explain where each match came from, and prepare a suggested correction for the document owner. A person reviews every change.

## What exists today

This repository contains a small, dependency-free Node.js prototype:

- A local web page for recording known wrong claims.
- A JSON API for creating and listing claims in process memory.
- Domain models and tests for claims, source evidence, correction approval, and planned monitoring.
- A source-readability guard in the evidence domain model.

It is a foundation, not a connected product. SharePoint search, authentication, durable storage, language-model matching, timeline discovery, owner assignment, and actual monitoring are **not implemented**. There are no external service credentials or live integrations. Do not enter confidential business information.

## Run locally

Requires Node.js 20 or later. No package installation is needed.

```sh
npm start
```

Open `http://127.0.0.1:3000`. To run the focused domain and API tests:

```sh
npm test
```

The service binds to `127.0.0.1` by default. Claims are held in memory and disappear when the process stops. The API has no sign-in and is only suitable for a local prototype; do not expose it to a network or use it with real company documents.

## Product boundaries

The initial product is for manufacturers and technical distributors (roughly 50–500 employees), with quality management as the likely buyer. The first supported source is intended to be SharePoint. The first workflow starts from a person reporting an incorrect price, lead time, or technical specification; it is not an automatic error detector.

The system should search only the sources available to the signed-in user and report the scope it actually searched. Candidate matches should retain source references, observed dates, copied passages or links, match type, and confidence. Confidence is per candidate/connection, not a claim that every occurrence was found. An owner receives a proposed correction and must approve it; approval never silently edits a source.

The MVP excludes email, automatic document edits, additional connectors, employee-spread attribution, and employee monitoring. The design must minimize personal data and support works-council engagement, especially for deployments in Germany. Low incident frequency is a commercial risk to validate with customers before broad product investment.

## Architecture

```text
Browser
  -> local Node.js HTTP server
     -> in-memory claim store (prototype only)
     -> domain rules (claim, evidence, approval, monitoring)

Future, not connected:
authenticated user -> permission-scoped SharePoint search -> candidate evidence
                   -> matching and confidence -> review task -> human approval
```

Keep source access checks in a trusted server-side connector, using the user's delegated access. Never accept a browser-supplied permission assertion as proof of access. Search results, snippets, links, and dates must be limited to what that user may read. The current domain guard is a testable seam only; it is not authentication or a production authorization system.

## Configuration

`.env.example` contains only local bind settings (`HOST`, `PORT`), not secrets. The app does not load environment files automatically; export those values in your shell or set them directly when launching Node. Do not add tokens, tenant IDs, or credentials to source control. Integration credentials and identity configuration should be designed with the real authentication and hosting model before a connector is implemented.

See [PLAN.md](PLAN.md) for the implementation plan and [ROADMAP.md](ROADMAP.md) for phased product milestones.
