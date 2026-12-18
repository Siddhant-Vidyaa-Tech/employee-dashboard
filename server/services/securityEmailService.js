function createSecurityEmailService({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  function isSecureProviderEndpoint() {
    if (typeof env.SECURITY_EMAIL_ENDPOINT !== "string") {return false;}
    try {
      const url = new URL(env.SECURITY_EMAIL_ENDPOINT);
      return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash;
    } catch { return false; }
  }

  function isLocalDevelopmentEndpoint() {
    if (env.NODE_ENV === "production" || typeof env.SECURITY_EMAIL_ENDPOINT !== "string") {return false;}
    try {
      const url = new URL(env.SECURITY_EMAIL_ENDPOINT);
      return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    } catch { return false; }
  }
  return {
    isConfigured() {
      const secureProvider = isSecureProviderEndpoint()
        && typeof env.SECURITY_EMAIL_API_KEY === "string"
        && env.SECURITY_EMAIL_API_KEY.length > 0;
      return secureProvider || isLocalDevelopmentEndpoint();
    },
    async send({ to, subject, text }) {
      if (!this.isConfigured()) {
        const error = new Error("Security email delivery is not configured");
        error.code = "EMAIL_DELIVERY_NOT_CONFIGURED";
        throw error;
      }
      const response = await fetchImpl(env.SECURITY_EMAIL_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(env.SECURITY_EMAIL_API_KEY ? { authorization: `Bearer ${env.SECURITY_EMAIL_API_KEY}` } : {}),
        },
        body: JSON.stringify({ to, subject, text }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        const error = new Error("Security email delivery failed");
        error.code = "EMAIL_DELIVERY_FAILED";
        throw error;
      }
    },
  };
}

module.exports = { createSecurityEmailService };
