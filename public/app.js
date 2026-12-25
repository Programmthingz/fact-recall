const form = document.querySelector("#claim-form");
const formMessage = document.querySelector("#form-message");
const claimsList = document.querySelector("#claims-list");
const integrationStatus = document.querySelector("#integration-status");

function renderClaims(claims) {
  claimsList.replaceChildren();

  if (claims.length === 0) {
    const emptyState = document.createElement("li");
    emptyState.textContent = "No claims reported yet.";
    claimsList.append(emptyState);
    return;
  }

  for (const claim of claims) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    const original = document.createElement("p");
    const corrected = document.createElement("p");

    title.textContent = claim.title;
    original.textContent = `Reported value: ${claim.originalValue}`;
    corrected.textContent = `Correct value: ${claim.correctedValue}`;
    item.append(title, original, corrected);
    claimsList.append(item);
  }
}

async function loadClaims() {
  const response = await fetch("/api/claims");
  if (!response.ok) {
    throw new Error("Could not load reported claims.");
  }

  const data = await response.json();
  renderClaims(data.claims);
}

async function initialize() {
  try {
    const response = await fetch("/api/health");
    const status = await response.json();
    integrationStatus.textContent =
      `Status: ${status.status}. SharePoint and language-model integrations are not configured; ` +
      "records exist only in this process's memory.";
    await loadClaims();
  } catch (error) {
    integrationStatus.textContent = error.message;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  formMessage.textContent = "";

  const formData = new FormData(form);
  const claim = Object.fromEntries(formData.entries());

  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(claim)
    });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error ?? "Could not record this claim.");
    }

    form.reset();
    formMessage.textContent = "Claim recorded in memory for this prototype run.";
    await loadClaims();
  } catch (error) {
    formMessage.textContent = error.message;
  }
});

initialize();
