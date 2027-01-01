import { DomainError } from "../domain.js";

export class SourceProviderRegistry {
  #providers = new Map();

  constructor(providers) {
    if (!Array.isArray(providers) || providers.length === 0) {
      throw new DomainError("At least one source provider must be registered.");
    }

    for (const provider of providers) {
      if (
        !provider
        || typeof provider.id !== "string"
        || typeof provider.getStatus !== "function"
        || typeof provider.getDocuments !== "function"
        || typeof provider.search !== "function"
      ) {
        throw new DomainError("Each source provider must implement id, getStatus, getDocuments, and search.");
      }
      if (this.#providers.has(provider.id)) {
        throw new DomainError(`Source provider "${provider.id}" is already registered.`);
      }
      this.#providers.set(provider.id, provider);
    }
  }

  get(providerId) {
    const provider = this.#providers.get(providerId);
    if (!provider) {
      throw new DomainError(`Unknown source provider "${providerId}".`, "UNKNOWN_PROVIDER");
    }
    return provider;
  }

  listStatus() {
    return [...this.#providers.values()].map((provider) => provider.getStatus());
  }
}
