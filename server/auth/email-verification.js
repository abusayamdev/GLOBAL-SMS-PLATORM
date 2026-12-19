// Provider-independent email-verification delivery boundary.
//
// A configured adapter must implement:
//   sendVerificationEmail({ user: {id,email,name}, url, token }, request?)
// resolving only after the message was accepted for delivery by the provider
// and rejecting otherwise. Adapters must never log the url or token.
//
// No production provider is configured yet (see SECURITY_POLICY.md for the
// future provider configuration list). Until one is implemented and selected
// via EMAIL_PROVIDER, public registration works without requiring email
// verification and no verification email is claimed as sent.
export function emailAdapterIsConfigured(adapter) {
  if (!adapter) return false;
  const configured = adapter.isConfigured;
  if (typeof configured === "function") return configured() === true;
  return configured === true;
}

export function createMockEmailVerificationAdapter() {
  const sends = [];
  return Object.freeze({
    providerName: "mock",
    isConfigured: () => true,
    sends,
    async sendVerificationEmail(data) {
      sends.push({
        userId: data.user.id,
        email: data.user.email,
        url: data.url,
        token: data.token,
      });
    },
  });
}

export function createUnconfiguredEmailVerificationAdapter() {
  return Object.freeze({
    providerName: null,
    isConfigured: () => false,
    async sendVerificationEmail() {
      throw new Error("Email verification delivery is not configured.");
    },
  });
}

export function createEmailVerificationAdapterFromConfig(config) {
  // The mock adapter exists for automated tests and local development only;
  // it must never be reachable in production.
  if (config?.emailProvider === "mock" && config?.isProduction !== true) {
    return createMockEmailVerificationAdapter();
  }
  return createUnconfiguredEmailVerificationAdapter();
}
