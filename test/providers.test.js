import test from "node:test";
import assert from "node:assert/strict";
import { createSharePointProvider } from "../src/providers/sharepoint.js";
import { SourceProviderRegistry } from "../src/providers/registry.js";
import { DomainError } from "../src/domain.js";

test("SharePoint remains unavailable with missing configuration and never returns fake data", () => {
  const provider = createSharePointProvider({ environment: {} });
  const status = provider.getStatus();

  assert.equal(status.available, false);
  assert.equal(status.state, "configuration_required");
  assert.deepEqual(status.missingConfiguration, [
    "SHAREPOINT_TENANT_ID",
    "SHAREPOINT_CLIENT_ID",
    "SHAREPOINT_SITE_ID"
  ]);
  assert.throws(() => provider.getDocuments(), {
    name: "DomainError",
    code: "SHAREPOINT_NOT_AVAILABLE"
  });
  assert.throws(() => provider.search({}, [], {}), {
    name: "DomainError",
    code: "SHAREPOINT_NOT_AVAILABLE"
  });
});

test("configured SharePoint metadata does not imply a live connector", () => {
  const provider = createSharePointProvider({
    environment: {
      SHAREPOINT_TENANT_ID: "tenant-placeholder",
      SHAREPOINT_CLIENT_ID: "client-placeholder",
      SHAREPOINT_SITE_ID: "site-placeholder"
    }
  });
  const status = provider.getStatus();
  assert.equal(status.available, false);
  assert.equal(status.state, "connector_implementation_pending");
  assert.match(status.detail, /not implemented/);
});

test("source provider registry validates its provider contract and rejects unknown providers", () => {
  const provider = {
    id: "local_files",
    getStatus: () => ({ id: "local_files", available: true }),
    getDocuments: () => [],
    search: () => []
  };
  const registry = new SourceProviderRegistry([provider]);
  assert.deepEqual(registry.listStatus(), [{ id: "local_files", available: true }]);
  assert.equal(registry.get("local_files"), provider);
  assert.throws(() => registry.get("sharepoint"), { code: "UNKNOWN_PROVIDER" });
  assert.throws(() => new SourceProviderRegistry([{ id: "broken" }]), DomainError);
  assert.throws(() => new SourceProviderRegistry([provider, provider]), /already registered/);
});
