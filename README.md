# Fact Recall

**Find the wrong fact. Trace its spread. Fix it with confidence.**

Fact Recall helps a quality team respond to a concrete, already-confirmed error in a business document. A person reports the wrong value and the confirmed correction; the app searches a bounded source set, explains likely matches, and prepares suggested corrections for document owners to review.

## What this version does

This is an end-to-end **local demo** built with Node.js built-ins and no third-party packages:

- Report a wrong claim and its proposed correct value.
- Search six fictional business-document records for exact text and simple equivalent durations (for example, `4 weeks` and `28 days`).
- Show every candidate's source passage, sample owner, update date, match kind, reason, and heuristic confidence.
- Show an evidence timeline. Copy links are explicit metadata in the synthetic catalog; the earliest dated match is not claimed to be the proven origin.
- Create a suggested correction task for the sample document owner. The sample owner can approve or reject it.
- Run a manual follow-up scan that labels occurrences as new, still present, or reappeared after a missed scan.
- Keep all sample source content read-only. An approval records a decision; it does not edit a document.

**No Microsoft account or tenant is connected.** The seeded library is fictional and bundled with the app. No SharePoint search, LLM, email, external data, or background monitoring is used. Do not enter confidential information.

## Run and try the workflow

Requires Node.js 20 or later. No dependency installation is needed.

```sh
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000), choose **Load sample case**, then **Report claim and scan demo library**. From the result cards, create one or more owner tasks, approve or reject them as the clearly labeled demo owner, and run a read-only follow-up scan. The old values remain in the unchanged sample records, so the scan reports them as still present. A newly found occurrence after an empty scan is labeled as reappeared.

Run the domain, workflow, and HTTP tests with:

```sh
npm test
```

Claims, scans, decisions, and tasks live in process memory and disappear when the server stops. `HOST` defaults to `127.0.0.1`; do not bind this demo to a shared network.

## Matching and confidence

The demo has a small, deterministic matcher—not a language model. It normalizes case, punctuation, and common number words for exact matching. For durations it compares days, weeks, and months using 7 days per week and 30 days per month, with a two-day tolerance. Direct and equivalent-value matches receive separate heuristic scores; each result includes its rule and evidence.

Those scores are **not calibrated probabilities**. The app searches only its six built-in examples, does not understand arbitrary paraphrases or all fact types, and cannot claim exhaustive recall. Each scan displays its complete demo scope and these limitations.

## Local API

The browser uses these endpoints; all data is local to the running process:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Report demo mode, sample count, and disconnected integrations |
| `GET` / `POST` | `/api/claims` | List or report claims |
| `GET` | `/api/claims/:id` | Read a claim, scans, evidence timeline, tasks, and re-check records |
| `POST` | `/api/claims/:id/scans` | Search the synthetic library without changing it |
| `POST` | `/api/claims/:id/tasks` | Create a suggested correction for a candidate |
| `POST` | `/api/tasks/:id/decision` | Record an approve/reject decision as its synthetic owner |

## Architecture and production boundary

```text
Browser
  -> local Node.js HTTP server
     -> in-memory workflow
     -> read-only synthetic library
     -> exact/duration matching, evidence timeline, owner-task decisions

Not connected:
delegated user identity -> permission-scoped SharePoint search -> production workflow
```

The demo owner selector is not authentication or authorization. Before using real documents, the product needs sign-in, server-side delegated SharePoint access, and result filtering that preserves each user's existing permissions. It also needs durable storage, verified document ownership, auditing, retention controls, deployment hardening, and a security/privacy review. Any production workflow should continue showing search scope and per-match confidence; it must not suggest exhaustive recall.

The initial customer hypothesis is manufacturers and technical distributors of roughly 50–500 employees, with quality management as buyer. Validate the cost and frequency of incidents before expanding. Plan for data minimization and works-council engagement, especially in Germany.

The first-version boundary excludes automatic error detection, automatic document edits, email, additional connectors, employee-spread attribution, and employee monitoring.

See [PLAN.md](PLAN.md) for what is implemented and what remains, and [ROADMAP.md](ROADMAP.md) for evidence-gated phases.
