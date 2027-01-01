import { searchDocuments } from "../search.js";

export function createCombinedProvider({ getDocuments }) {
  return {
    id: "combined",
    label: "Local files and synthetic demo",
    getStatus() {
      return {
        id: "combined",
        label: "Local files and synthetic demo",
        available: true,
        state: "ready",
        detail: "Searches selected local files and the fictional demo records together."
      };
    },
    getDocuments,
    search(claim, documents, options) {
      return searchDocuments(claim, documents, options);
    }
  };
}
