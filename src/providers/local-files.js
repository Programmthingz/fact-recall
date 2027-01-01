import { searchLocalDocuments } from "../search.js";

export function createLocalFilesProvider({ getDocuments }) {
  return {
    id: "local_files",
    label: "Selected local files",
    getStatus() {
      return {
        id: "local_files",
        label: "Selected local files",
        available: true,
        state: "ready",
        detail: "Import UTF-8 .txt, .md, or .csv files explicitly. Content stays in memory on this device."
      };
    },
    getDocuments,
    search(claim, documents, options) {
      return searchLocalDocuments(claim, documents, options);
    }
  };
}
