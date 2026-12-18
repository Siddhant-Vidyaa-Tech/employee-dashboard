function unavailable() {
  const error = new Error("Private employee document storage is not configured.");
  error.code = "DOCUMENT_STORAGE_UNAVAILABLE";
  error.status = 503;
  return error;
}

// Port for a private object-store adapter. No public URLs are ever generated.
// The default intentionally fails closed until a storage provider is approved.
function createDocumentStorage(adapter = null) {
  return {
    async putPrivate(input) {
      if (!adapter || typeof adapter.putPrivate !== "function") {throw unavailable();}
      return adapter.putPrivate(input);
    },
    async getPrivate(storageKey) {
      if (!adapter || typeof adapter.getPrivate !== "function") {throw unavailable();}
      return adapter.getPrivate(storageKey);
    },
  };
}

module.exports = { createDocumentStorage };
