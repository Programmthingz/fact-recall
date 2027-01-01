const form = document.querySelector("#claim-form");
const importForm = document.querySelector("#import-form");
const localFilesInput = document.querySelector("#local-files");
const importPanel = document.querySelector("#import-panel");
const libraryStatus = document.querySelector("#library-status");
const sourceScope = document.querySelector("#source-scope");
const providerGuidance = document.querySelector("#provider-guidance");
const workspace = document.querySelector("#claim-workspace");
const errorMessage = document.querySelector("#error-message");
const demoStatus = document.querySelector("#demo-status");
const claimHistory = document.querySelector("#claim-history");
const candidateList = document.querySelector("#candidate-list");
const searchScope = document.querySelector("#search-scope");
const timeline = document.querySelector("#provenance-timeline");
const taskList = document.querySelector("#task-list");
const monitorStatus = document.querySelector("#monitor-status");
const scanHistory = document.querySelector("#scan-history");

let activeClaimId = null;
let claimsCache = [];
let libraryCache = null;
let providersById = new Map();

async function api(path, options = {}) {
  const response = await fetch(path, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed (${response.status}).`);
  }
  return payload;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) {
    element.textContent = text;
  }
  if (className) {
    element.className = className;
  }
  return element;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}

function renderClaimHistory(claims) {
  claimHistory.replaceChildren();

  if (claims.length === 0) {
    claimHistory.append(node("li", "No claims reported in this run yet.", "empty-state"));
    return;
  }

  for (const claim of claims) {
    const item = node("li", undefined, "history-item");
    const button = node("button", undefined, "history-button");
    button.type = "button";
    button.dataset.action = "open-claim";
    button.dataset.claimId = claim.id;
    button.setAttribute("aria-current", claim.id === activeClaimId ? "true" : "false");
    button.append(
      node("strong", claim.title),
      node("span", `${claim.product} · ${claim.originalValue} → ${claim.correctedValue}`),
      node("small", `Reported ${formatDate(claim.reportedAt)}`)
    );
    item.append(button);
    claimHistory.append(item);
  }
}

function renderClaim(view) {
  const { claim } = view;
  document.querySelector("#active-claim-title").textContent = claim.title;
  document.querySelector("#active-original").textContent = claim.originalValue;
  document.querySelector("#active-corrected").textContent = claim.correctedValue;
  document.querySelector("#claim-reported-at").textContent =
    `Reported ${formatDate(claim.reportedAt)} · status: ${claim.status}`;
  workspace.hidden = false;
  renderClaimHistory(claimsCache);
  renderScope(view.latestScan?.sourceScope);
  renderCandidates(view);
  renderTimeline(view.latestScan?.timeline);
  renderTasks(view);
  renderMonitoring(view);
}

function renderScope(scope) {
  searchScope.replaceChildren();
  if (!scope) {
    searchScope.append(node("p", "No scan has been run for this claim yet."));
    return;
  }

  const details = node("details", undefined, "scope-details");
  details.append(
    node("summary", `${scope.label} · ${scope.documentsSearched.length} documents searched`),
    node("p", scope.description)
  );
  const documents = node("ul", undefined, "scope-document-list");
  for (const document of scope.documentsSearched) {
    const sourceLabel = document.sourceType === "local_file" ? "selected local file" : "synthetic demo record";
    documents.append(node("li", `${document.title} · ${sourceLabel} · added ${formatDate(document.updatedAt)}`));
  }
  details.append(documents);
  const limitations = node("ul", undefined, "limitation-list");
  for (const limitation of scope.limitations) {
    limitations.append(node("li", limitation));
  }
  details.append(node("strong", "Scope and limitations"));
  details.append(limitations);
  searchScope.append(details);
}

function renderCandidates(view) {
  candidateList.replaceChildren();
  const scan = view.latestScan;
  const count = document.querySelector("#scan-count");
  count.textContent = scan ? `${scan.candidates.length} candidate${scan.candidates.length === 1 ? "" : "s"}` : "Not scanned";

  if (!scan || scan.candidates.length === 0) {
    candidateList.append(node("p", "No supported matches were found in this searched scope. This does not mean other files or values are clear.", "empty-state"));
    return;
  }

  const tasksByCandidate = new Map(view.tasks.map((task) => [task.candidateId, task]));
  for (const candidate of scan.candidates) {
    const card = node("article", undefined, "candidate-card");
    const top = node("div", undefined, "candidate-topline");
    const heading = node("h3", candidate.documentTitle);
    const matchLabel = candidate.matchType === "exact" ? "Exact text" : "Duration-equivalent";
    const badge = node("span", `${matchLabel} · ${Math.round(candidate.confidence * 100)}% heuristic score`, "match-badge");
    top.append(heading, badge);
    card.append(top);

    const observedLabel = candidate.sourceType === "local_file" ? "Selected in this session" : "Sample updated";
    card.append(node("p", `Owner: ${candidate.ownerName} · ${observedLabel} ${formatDate(candidate.observedAt)}`, "candidate-meta"));
    card.append(node("blockquote", `“${candidate.excerpt}”`, "evidence-quote"));
    card.append(node("p", `Matched source value: ${candidate.matchedValue}`, "matched-value"));

    const reasons = node("ul", undefined, "reason-list");
    for (const reason of candidate.confidenceReasons) {
      reasons.append(node("li", reason));
    }
    card.append(reasons);
    card.append(node("p", `Confidence method: ${candidate.confidenceMethod.replaceAll("_", " ")}. Scores are heuristic, not calibrated probabilities.`, "confidence-footnote"));
    const referenceLabel = candidate.sourceType === "local_file" ? "Session-only file reference" : "Synthetic source reference";
    card.append(node("p", `${referenceLabel}: ${candidate.sourceUrl}`, "source-reference"));

    const existingTask = tasksByCandidate.get(candidate.id);
    const action = node("button", existingTask ? "Owner task already created" : "Create suggested correction task", "button button-secondary");
    action.type = "button";
    action.disabled = Boolean(existingTask);
    if (!existingTask) {
      action.dataset.action = "create-task";
      action.dataset.candidateId = candidate.id;
    }
    card.append(action);
    candidateList.append(card);
  }
}

function renderTimeline(provenance) {
  timeline.replaceChildren();
  if (!provenance || provenance.items.length === 0) {
    timeline.append(node("p", "Run a scan to build a timeline from matches in the selected scope.", "empty-state"));
    return;
  }

  const itemsById = new Map();
  for (const item of provenance.items) {
    const entry = node("article", undefined, "timeline-item");
    const role = item.role === "earliest_located_match"
      ? "Earliest located match in this searched scope"
      : "Later matching document in this scope";
    const dateLabel = item.sourceType === "local_file" ? "Added to this session" : "Sample updated";
    entry.append(
      node("span", role, "timeline-role"),
      node("h3", item.documentTitle),
      node("time", `${dateLabel} ${formatDate(item.observedAt)}`),
      node("p", `“${item.excerpt}”`, "timeline-excerpt"),
      node("p", `${Math.round(item.confidence * 100)}% heuristic score`, "microcopy")
    );
    itemsById.set(item.candidateId, { entry, item });
    timeline.append(entry);
  }

  if (provenance.connections.length > 0) {
    const connections = node("div", undefined, "timeline-connections");
    connections.append(node("h3", "Catalog copy links"));
    for (const connection of provenance.connections) {
      const source = itemsById.get(connection.fromCandidateId)?.item;
      const target = itemsById.get(connection.toCandidateId)?.item;
      if (!source || !target) {
        continue;
      }

      connections.append(node(
        "p",
        `${source.documentTitle} → ${target.documentTitle} · ${Math.round(connection.confidence * 100)}% connection confidence · ${connection.evidence}`
      ));
    }
    timeline.append(connections);
  }
  timeline.append(node("p", provenance.caveat, "timeline-caveat"));
}

function renderTasks(view) {
  taskList.replaceChildren();
  if (view.tasks.length === 0) {
    taskList.append(node("p", "No owner tasks yet. Create one from a candidate above.", "empty-state"));
    return;
  }

  for (const task of view.tasks) {
    const card = node("article", undefined, "task-card");
    card.append(
      node("span", task.status.replaceAll("_", " "), `task-status status-${task.status}`),
      node("h3", task.documentTitle),
      node("p", `Assigned synthetic owner: ${task.ownerName}`),
      node("p", `Suggested change: ${task.originalValue} → ${task.proposedValue}`, "suggested-change"),
      node("p", `Source reference: ${task.sourceUrl}`, "source-reference")
    );

    if (task.status === "pending_approval") {
      const note = node("p", "Demo reviewer selection only; this does not authenticate a real document owner.", "confidence-footnote");
      const actions = node("div", undefined, "task-actions");
      for (const decision of ["approved", "rejected"]) {
        const label = decision === "approved" ? `Approve as ${task.ownerName}` : `Reject as ${task.ownerName}`;
        const button = node("button", label, decision === "approved" ? "button button-primary" : "button button-secondary");
        button.type = "button";
        button.dataset.action = "decide-task";
        button.dataset.taskId = task.id;
        button.dataset.decision = decision;
        button.dataset.actorId = task.ownerId;
        actions.append(button);
      }
      card.append(note, actions);
    } else {
      const decision = task.status === "approved" ? "Approved" : "Rejected";
      card.append(node("p", `${decision} by ${task.ownerName} · ${formatDate(task.reviewedAt)}. Source document unchanged.`, "decision-note"));
    }
    taskList.append(card);
  }
}

function renderMonitoring(view) {
  monitorStatus.replaceChildren();
  scanHistory.replaceChildren();
  const monitorCount = view.monitoringRecords.length;
  if (monitorCount === 0) {
    monitorStatus.append(node("p", "Approve an owner task to enable a manual re-check for its old value. No background monitoring runs."));
  } else {
    monitorStatus.append(node("p", `${monitorCount} approved task${monitorCount === 1 ? "" : "s"} ready for manual read-only re-check. No source was changed and no automatic monitoring is running.`));
  }

  if (view.scans.length === 0) {
    scanHistory.append(node("li", "No scans yet.", "empty-state"));
    return;
  }

  for (const scan of [...view.scans].reverse()) {
    const item = node("li", undefined, "scan-history-item");
    item.append(
      node("strong", `Scan ${scan.scanNumber} · ${formatDate(scan.scannedAt)}`),
      node("span", `${scan.candidates.length} match${scan.candidates.length === 1 ? "" : "es"} found`)
    );
    if (scan.candidates.length > 0) {
      const labels = scan.candidates.map((candidate) => {
        const state = candidate.observationState.replaceAll("_", " ");
        return `${candidate.documentTitle}: ${state}`;
      });
      item.append(node("small", labels.join(" · ")));
    }
    scanHistory.append(item);
  }
}

async function refreshClaimHistory() {
  const data = await api("/api/claims");
  claimsCache = data.claims;
  renderClaimHistory(data.claims);
}

function renderLibrary(library) {
  libraryCache = library;
  libraryStatus.replaceChildren();
  if (library.importedFileCount === 0) {
    libraryStatus.append(node("p", "No local files selected yet."));
    return;
  }

  const heading = node("p", `${library.importedFileCount} local file${library.importedFileCount === 1 ? "" : "s"} available in this session:`);
  const list = node("ul", undefined, "library-file-list");
  for (const file of library.importedFiles) {
    const size = `${(file.sizeBytes / 1024).toFixed(1)} KiB`;
    const item = node("li", undefined, "library-file-item");
    item.append(node("span", `${file.title} · ${size}`));
    const removeButton = node("button", "Remove", "button button-secondary button-small");
    removeButton.type = "button";
    removeButton.dataset.action = "remove-local-file";
    removeButton.dataset.fileId = file.id;
    item.append(removeButton);
    list.append(item);
  }
  libraryStatus.append(heading, list);
}

function updateSourceSelection() {
  const selected = sourceScope.value;
  const sharePoint = providersById.get("sharepoint");
  importPanel.hidden = selected === "sharepoint";
  providerGuidance.replaceChildren();

  if (selected === "sharepoint") {
    providerGuidance.hidden = false;
    providerGuidance.classList.add("provider-unavailable");
    providerGuidance.append(
      node("strong", "SharePoint is not connected or implemented."),
      node("p", sharePoint?.detail ?? "No SharePoint connection is active."),
      node("p", "No tenant request will be made, and this selection will not fall back to local files. Choose Local files or Synthetic demo to continue.")
    );
    return;
  }

  providerGuidance.hidden = true;
  providerGuidance.classList.remove("provider-unavailable");
}

async function openClaim(claimId) {
  const view = await api(`/api/claims/${encodeURIComponent(claimId)}`);
  activeClaimId = claimId;
  renderClaim(view);
  await refreshClaimHistory();
}

async function importSelectedFiles(event) {
  event.preventDefault();
  clearError();
  const importButton = document.querySelector("#import-button");
  importButton.disabled = true;

  try {
    const files = [...localFilesInput.files];
    if (files.length === 0) {
      throw new Error("Choose at least one .txt, .md, or .csv file.");
    }

    const limits = libraryCache?.limits;
    if (limits) {
      if (files.length > limits.maxFilesPerImport) {
        throw new Error(`Choose no more than ${limits.maxFilesPerImport} files per import.`);
      }
      if ((libraryCache.importedFileCount + files.length) > limits.maxFilesInSession) {
        throw new Error(`This session can hold at most ${limits.maxFilesInSession} selected files.`);
      }
      const batchSize = files.reduce((total, file) => total + file.size, 0);
      if (batchSize > limits.maxBatchBytes) {
        throw new Error(`Selected files exceed the ${(limits.maxBatchBytes / 1024 / 1024).toFixed(0)} MiB per-import limit.`);
      }
      const tooLarge = files.find((file) => file.size > limits.maxFileBytes);
      if (tooLarge) {
        throw new Error(`${tooLarge.name} is larger than the ${(limits.maxFileBytes / 1024 / 1024).toFixed(0)} MiB per-file limit.`);
      }
    }

    const importedFiles = await Promise.all(files.map(async (file) => {
      let content;
      try {
        content = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      } catch {
        throw new Error(`${file.name}: could not decode as UTF-8. Re-save it as UTF-8 and retry.`);
      }
      return { name: file.name, content };
    }));

    const { library } = await api("/api/library/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ files: importedFiles })
    });
    renderLibrary(library);
    localFilesInput.value = "";
  } catch (error) {
    showError(error.message);
  } finally {
    importButton.disabled = false;
  }
}

async function createClaim(event) {
  event.preventDefault();
  clearError();
  if (sourceScope.value === "sharepoint") {
    showError("SharePoint is not available yet. No scan or local fallback was run. Choose Local files or Synthetic demo.");
    updateSourceSelection();
    return;
  }
  const reportButton = document.querySelector("#report-button");
  reportButton.disabled = true;

  try {
    const input = Object.fromEntries(new FormData(form).entries());
    const { claim } = await api("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input)
    });
    activeClaimId = claim.id;
    await api(`/api/claims/${encodeURIComponent(claim.id)}/scans`, { method: "POST" });
    await openClaim(claim.id);
    form.reset();
  } catch (error) {
    showError(error.message);
  } finally {
    reportButton.disabled = false;
  }
}

async function handleAction(button) {
  clearError();
  button.disabled = true;
  try {
    if (button.dataset.action === "open-claim") {
      await openClaim(button.dataset.claimId);
      return;
    }
    if (button.dataset.action === "remove-local-file") {
      const { library } = await api(`/api/library/${encodeURIComponent(button.dataset.fileId)}`, {
        method: "DELETE"
      });
      renderLibrary(library);
      if (activeClaimId) await openClaim(activeClaimId);
      return;
    }
    if (!activeClaimId) {
      return;
    }

    if (button.dataset.action === "create-task") {
      await api(`/api/claims/${encodeURIComponent(activeClaimId)}/tasks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ candidateId: button.dataset.candidateId })
      });
      await openClaim(activeClaimId);
    } else if (button.dataset.action === "decide-task") {
      await api(`/api/tasks/${encodeURIComponent(button.dataset.taskId)}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          actorId: button.dataset.actorId,
          decision: button.dataset.decision
        })
      });
      await openClaim(activeClaimId);
    } else if (button.dataset.action === "rescan") {
      await api(`/api/claims/${encodeURIComponent(activeClaimId)}/scans`, { method: "POST" });
      await openClaim(activeClaimId);
    }
  } catch (error) {
    showError(error.message);
  } finally {
    if (button.isConnected) {
      button.disabled = false;
    }
  }
}

document.querySelector("#sample-button").addEventListener("click", () => {
  document.querySelector("#claim-title").value = "AX7 standard lead time";
  document.querySelector("#claim-product").value = "AX7";
  document.querySelector("#original-value").value = "4 weeks";
  document.querySelector("#corrected-value").value = "6 weeks";
  document.querySelector("#source-scope").value = "demo_library";
  document.querySelector("#claim-title").focus();
});

claimHistory.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action='open-claim']");
  if (button) {
    handleAction(button);
  }
});

document.querySelector("#claim-workspace").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (button) {
    handleAction(button);
  }
});

form.addEventListener("submit", createClaim);
importForm.addEventListener("submit", importSelectedFiles);
sourceScope.addEventListener("change", updateSourceSelection);

libraryStatus.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action='remove-local-file']");
  if (button) handleAction(button);
});

async function initialize() {
  try {
    const health = await api("/api/health");
    const providerResponse = await api("/api/providers");
    providersById = new Map(providerResponse.providers.map((provider) => [provider.id, provider]));
    const sharePointOption = sourceScope.querySelector("option[value='sharepoint']");
    if (sharePointOption && providersById.has("sharepoint")) {
      sharePointOption.textContent = providersById.get("sharepoint").available
        ? "SharePoint"
        : "SharePoint — setup required";
    }
    const library = await api("/api/library");
    renderLibrary(library);
    updateSourceSelection();
    demoStatus.textContent =
      `Ready: ${health.demoDocuments} fictional examples, ${library.importedFileCount} selected local files, and no connected identity or external service.`;
    await refreshClaimHistory();
  } catch (error) {
    demoStatus.textContent = "The local demo API is not available.";
    showError(error.message);
  }
}

initialize();
