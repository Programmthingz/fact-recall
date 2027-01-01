import { DomainError } from "../domain.js";

const requiredEnvironment = [
  "SHAREPOINT_TENANT_ID",
  "SHAREPOINT_CLIENT_ID",
  "SHAREPOINT_SITE_ID"
];

export function createSharePointProvider({ environment = process.env } = {}) {
  const missingConfiguration = requiredEnvironment
    .filter((environmentName) => !environment[environmentName]?.trim());

  return {
    id: "sharepoint",
    label: "SharePoint",
    getStatus() {
      return {
        id: "sharepoint",
        label: "SharePoint",
        available: false,
        state: missingConfiguration.length > 0
          ? "configuration_required"
          : "connector_implementation_pending",
        missingConfiguration,
        detail: missingConfiguration.length > 0
          ? `A future connector will require ${missingConfiguration.join(", ")}. Even when present, no SharePoint connection is active in this version.`
          : "Configuration values are present, but Microsoft Graph authentication and search are not implemented. No network call will be made."
      };
    },
    getDocuments() {
      throw new DomainError(
        "SharePoint is not available yet. Use selected local files or the synthetic demo; no local fallback will run.",
        "SHAREPOINT_NOT_AVAILABLE"
      );
    },
    search() {
      throw new DomainError(
        "SharePoint search is not implemented. No tenant request was made; choose another source explicitly.",
        "SHAREPOINT_NOT_AVAILABLE"
      );
    }
  };
}
