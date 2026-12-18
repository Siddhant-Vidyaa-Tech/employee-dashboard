const KEY_PATTERN = /^[a-z][a-z0-9-]*:(ip|account):([a-f0-9]{64})$/;

class CloudflareRateLimiterUnavailableError extends Error {
  constructor() {
    super("Cloudflare login rate-limit bindings are unavailable.");
    this.name = "CloudflareRateLimiterUnavailableError";
  }
}

function createCloudflareLoginRateLimiter({
  ipBinding,
  accountBinding,
  retryAfterSeconds = 60,
} = {}) {
  if (!ipBinding || typeof ipBinding.limit !== "function"
    || !accountBinding || typeof accountBinding.limit !== "function"
    || !Number.isInteger(retryAfterSeconds) || retryAfterSeconds < 1) {
    throw new CloudflareRateLimiterUnavailableError();
  }

  return {
    async consume({ key }) {
      const match = typeof key === "string" ? KEY_PATTERN.exec(key) : null;
      if (!match) {throw new TypeError("A hashed login rate-limit key is required.");}

      const binding = match[1] === "ip" ? ipBinding : accountBinding;
      const result = await binding.limit({ key });
      if (typeof result?.success !== "boolean") {throw new CloudflareRateLimiterUnavailableError();}
      return { allowed: result.success, retryAfterSeconds };
    },
  };
}

function attachCloudflareLoginRateLimiter(app, env) {
  if (!app?.locals) {throw new TypeError("An Express app with locals is required.");}
  app.locals.authRateLimiter = createCloudflareLoginRateLimiter({
    ipBinding: env?.EMS_LOGIN_IP_LIMITER,
    accountBinding: env?.EMS_LOGIN_ACCOUNT_LIMITER,
  });
  return app.locals.authRateLimiter;
}

module.exports = {
  CloudflareRateLimiterUnavailableError,
  createCloudflareLoginRateLimiter,
  attachCloudflareLoginRateLimiter,
};
