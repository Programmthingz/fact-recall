import { searchDemoDocuments } from "../search.js";

export function createDemoLibraryProvider({ getDocuments }) {
  return {
    id: "demo_library",
    label: "Synthetic demo library",
    getStatus() {
      return {
        id: "demo_library",
        label: "Synthetic demo library",
        available: true,
        state: "ready",
        detail: "Six fictional example records bundled with Fact Recall."
      };
    },
    getDocuments,
    search(claim, documents, options) {
      return searchDemoDocuments(claim, documents, options);
    }
  };
}
