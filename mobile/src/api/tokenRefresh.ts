/**
 * Renew an expired sign-in ONCE, however many requests hit 401 together.
 *
 * The server rotates the refresh token on every use. Parallel renewals with the
 * same token are rejected from the third one on, which signed the user out.
 */
export interface TokenRefreshDeps {
  getAccessToken: () => Promise<string | null>;
  getRefreshToken: () => Promise<string | null>;
  requestRefresh: (refreshToken: string) => Promise<{ access_token: string; refresh_token?: unknown }>;
  saveAccessToken: (token: string) => Promise<unknown>;
  saveRefreshToken: (token: string) => Promise<unknown>;
}

export function createTokenRefresher(deps: TokenRefreshDeps) {
  let inFlight: { refreshToken: string; promise: Promise<string> } | null = null;

  async function renew(refreshToken: string): Promise<string> {
    const data = await deps.requestRefresh(refreshToken);
    // Signed out or switched account while waiting: do not overwrite that session.
    if (await deps.getRefreshToken() !== refreshToken) {
      throw new Error('Session changed while the sign-in was being renewed');
    }
    await deps.saveAccessToken(data.access_token);
    // Legacy responses carry no refresh token; keep the old one.
    if (typeof data.refresh_token === 'string' && data.refresh_token) {
      await deps.saveRefreshToken(data.refresh_token);
    }
    return data.access_token;
  }

  /** `failedAccessToken` is the token the rejected request was sent with. */
  return async function refreshAccessToken(failedAccessToken: string | null): Promise<string> {
    // A late 401: another request has already renewed, so reuse its result.
    const current = await deps.getAccessToken();
    if (failedAccessToken && current && current !== failedAccessToken) return current;

    const refreshToken = await deps.getRefreshToken();
    if (!refreshToken) throw { __noRefreshToken: true };

    // No await between this check and the assignment, so only one call starts.
    if (inFlight?.refreshToken === refreshToken) return inFlight.promise;
    const promise = renew(refreshToken).finally(() => {
      if (inFlight?.promise === promise) inFlight = null;
    });
    inFlight = { refreshToken, promise };
    return promise;
  };
}
