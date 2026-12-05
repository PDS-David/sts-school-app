import axios from 'axios';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  cacheGet, cacheSet, cacheInvalidatePrefix,
  enqueueRequest, getOutbox, removeFromOutbox, addFailedWrite,
  isOnline, subscribeConnectivity, setCacheNamespace, getCacheNamespace, getAttendanceIntents,
  type QueuedRequest,
} from '../offline';
import { sendQueuedAttendanceInOrder } from '../offline/attendanceOrdering';

// A write to e.g. `/scores/bulk` should invalidate cached GETs under
// `/scores` (including `/scores/report/:id`, `/scores/session-report/:id`,
// etc.), not just an exact URL match — callers rarely GET the same URL they
// POST to. `/admin/...` routes are nested two levels deep with genuinely
// separate resources (`/admin/users` vs `/admin/finance/invoices`), so keep
// two segments there; everything else uses just the first segment. This
// over-invalidates slightly in places (clearing a bit more than strictly
// necessary) rather than under-invalidating and leaving stale data behind —
// the safer direction for a mistake here.
function resourcePrefix(url: string): string {
  const parts = url.split('?')[0].split('/').filter(Boolean);
  if (parts.length === 0) return '/';
  if (parts[0] === 'admin' && parts.length > 1) return `/${parts[0]}/${parts[1]}`;
  return `/${parts[0]}`;
}
import { buildOfflineCacheUrl } from './offlineCacheScope';
import { emitForcedLogout, emitPinSetupRequired, emitPendingApproval } from './authEvents';
import { isPendingApprovalResponse, isPinSetupRequiredResponse } from './authPhase';
import { isPinCredentialRejection } from './pinSetup';
import { getSecureItem, setSecureItem, deleteSecureItems, migrateLegacyTokens } from './secureTokenStorage';
import { resolveApiBaseUrl } from '../../config/apiTarget';
import { shouldEnqueueOfflineWrite, isAccountSwitchCancellation } from '../offline/replayPolicy';
import { replayOutbox } from '../offline/outboxReplay';
import { isAttendanceRequestResolutionPending } from '../offline/attendanceConflicts';
import { createBackendReadinessGate } from './backendReadiness';

// Kicked off once at module load (not awaited here) and awaited lazily by
// the request interceptor below, so the very first request — and every
// request after it — is guaranteed to see tokens already migrated into
// SecureStore, without delaying app startup itself. See secureTokenStorage.ts.
const tokenMigration = migrateLegacyTokens();

/** Access token for authenticated native file transfers (the token remains in secure storage). */
export async function getAccessTokenForFileDownload(): Promise<string | null> {
  await tokenMigration;
  return getSecureItem('access_token');
}


// ── API base URL ───────────────────────────────────────────────────────────────
// Priority: EXPO_PUBLIC_API_URL (from an untracked mobile/.env, gitignored —
// see mobile/.env.example) > app.json's expo.extra.apiUrl > the Android
// emulator fallback below.
//
// The .env override exists specifically because relying on hand-editing
// app.json (a file tracked in git, shared by everyone) for local testing
// was fragile in practice — a `git pull` silently reverts any uncommitted
// edit there back to production the moment it's touched by an incoming
// commit, and there's no warning when that happens. A real session hit
// exactly this: local testing looked like it was working, but the app had
// actually been calling production the whole time, and the only clue was
// production returning 401s once its own security posture (JWT_SECRET,
// token lifetime) didn't match a token issued against the tester's own
// local backend. mobile/.env is never committed, so it can't be reverted
// by a pull — set it once per machine and forget about it.
//
// IMPORTANT — before giving this app to real teachers/parents/students:
//   1. Deploy the backend somewhere reachable over the internet (Render,
//      Railway, a VPS, etc.) with HTTPS.
//   2. Set expo.extra.apiUrl in mobile/app.json to that real URL
//      (e.g. "https://api.sowtheseedschools.ng"), NOT 10.0.2.2 — that address
//      only ever resolves to "this same computer" and only inside the Android
//      emulator. On a real phone it resolves to nothing and every request
//      will fail.
//   3. Rebuild the app (`eas build` or `expo run:android`) so the new value
//      is baked into the binary you actually install on phones. Make sure
//      no local mobile/.env is present on the machine doing that build —
//      it would override app.json's production URL right back to whatever
//      that .env says, in the built binary too, not just local dev.
const envUrl = process.env.EXPO_PUBLIC_API_URL;
const configuredUrl = Constants.expoConfig?.extra?.apiUrl as string | undefined;
// Resolution (and the staging re-validation) lives in config/apiTarget.js so tests execute this exact
// code. The literal `process.env.EXPO_PUBLIC_API_URL` above must stay in THIS file for Metro to inline it.
// A designated staging build (expo.extra.buildTarget, written by app.config.js only when
// STS_BUILD_TARGET=staging) throws here rather than silently using production; ordinary builds are unaffected.
export const BASE_URL = resolveApiBaseUrl({ envUrl, configuredUrl, extra: Constants.expoConfig?.extra });

if (__DEV__) {
  if (envUrl) {
    console.log(`[api/client] Using EXPO_PUBLIC_API_URL override from mobile/.env: ${envUrl}`);
  } else if (!configuredUrl) {
    console.warn(
      '[api/client] No expo.extra.apiUrl set in app.json — falling back to the ' +
      'Android emulator address (10.0.2.2). This will NOT work on a real device.',
    );
  }
}

const api = axios.create({ baseURL: BASE_URL, timeout: 15000 });


// Render Free services can take about a minute to wake after idle. Probe the
// public readiness endpoint before dispatching the user's request so the
// normal 15-second API timeout does not misclassify a cold start as offline.
const backendReadiness = createBackendReadinessGate(async (url, timeoutMs) => {
  // Check connectivity only when a readiness probe is due, not on every API
  // request. If offline, let the existing cache/outbox policy handle it quickly.
  if (!await isOnline().catch(() => false)) {
    const offlineError = new Error('Network unavailable before backend readiness check');
    (offlineError as any).code = 'ERR_OFFLINE';
    throw offlineError;
  }
  return axios.get(url, { timeout: timeoutMs });
});

// ── Request interceptor: attach access token ──────────────────────────────────
api.interceptors.request.use(async (config) => {
  if ((config as any)._cacheNamespace === undefined) {
    (config as any)._cacheNamespace = getCacheNamespace();
  }
  const requestNamespace = (config as any)._cacheNamespace as string;
  await tokenMigration;
  // Never attach whichever account's token happens to be in SecureStore now
  // to a request that was created under a different signed-in account.
  if (requestNamespace !== getCacheNamespace()) {
    throw new axios.CanceledError('Session changed before request could be sent');
  }
  try {
    await backendReadiness.ensureReady(BASE_URL);
  } catch (error) {
    // Preserve the original API request context so the existing offline/cache
    // policy handles a failed wake-up exactly as it handles other network loss.
    // Parallel requests share one probe and therefore one error object, so each
    // needs its own copy: writing `config` onto the shared one served (or queued)
    // one request using another request's URL and body.
    const failure = error as any;
    throw new axios.AxiosError(failure?.message, failure?.code, config, failure?.request, failure?.response);
  }
  if (requestNamespace !== getCacheNamespace()) {
    throw new axios.CanceledError('Session changed before request could be sent');
  }
  const token = await getSecureItem('access_token');
  if (requestNamespace !== getCacheNamespace()) {
    throw new axios.CanceledError('Session changed before request could be sent');
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Response interceptor ──────────────────────────────────────────────────────
// 1. On success: cache GET responses so they're available offline later.
// 2. On failure:
//    - 401 → existing token-refresh flow.
//    - Network-level failure (server never reached) on a GET → serve cached data.
//    - Network-level failure on a write (POST/PUT/PATCH/DELETE) → queue it in the
//      outbox and resolve as "queued" so the UI can carry on optimistically.
api.interceptors.response.use(
  async (res) => {
    const method = (res.config.method ?? 'get').toLowerCase();
    if (method === 'get') {
      // Binary report downloads are files, not JSON offline-cache entries.
      if (res.config.responseType === 'arraybuffer' || res.config.responseType === 'blob') return res;
      await cacheSet(buildOfflineCacheUrl(res.config.url ?? '', res.config.params as any, ((res.config.headers as any)?.get?.('x-school-code') ?? (res.config.headers as any)?.['x-school-code'] ?? (api.defaults.headers.common as any)?.['x-school-code']) as string | undefined), res.data, (res.config as any)._cacheNamespace ?? getCacheNamespace());
    } else {
      // Real, server-confirmed write — safe to drop stale cached reads for
      // this resource area. (Queued-offline writes never reach this branch;
      // they resolve via the catch handler below instead, so nothing gets
      // invalidated until the write actually lands.)
      await cacheInvalidatePrefix(resourcePrefix(res.config.url ?? ''), (res.config as any)._cacheNamespace ?? getCacheNamespace());
    }
    return res;
  },
  async (error) => {
    // Account-switch cancellations are intentional, not network failures;
    // never turn them into queued writes for the previous session.
    if (isAccountSwitchCancellation(error)) return Promise.reject(error);
    if (!error.response || [502, 503, 504].includes(error.response.status)) {
      backendReadiness.invalidate();
    }
    const original = error.config;
    const requestNamespace = (original as any)?._cacheNamespace ?? getCacheNamespace();
    const method = (original?.method ?? 'get').toLowerCase();

    // The server refuses every protected route until a student/parent/teacher
    // has set their six-digit PIN. Tell AuthContext so the mandatory setup
    // screen re-engages even if local state was stale; the error itself still
    // propagates to the caller unchanged.
    if (isPinSetupRequiredResponse(error.response?.status, error.response?.data)) {
      emitPinSetupRequired();
    }
    // Same idea for an account that is (again) awaiting approval: re-engage the pending screen.
    if (isPendingApprovalResponse(error.response?.status, error.response?.data)) {
      emitPendingApproval();
    }

    // ── Existing auth-refresh flow (server reachable, just expired token) ──────
    // A 401 from POST /auth/pin that names the CURRENT CREDENTIAL as wrong is
    // not an expired token: refreshing and replaying it would count a second
    // throttle attempt and rotate the session for nothing (see pinSetup.ts).
    if (
      error.response?.status === 401 && !original._retry &&
      !isPinCredentialRejection(original.url, error.response.status, error.response.data)
    ) {
      original._retry = true;
      try {
        const refresh = await getSecureItem('refresh_token');
        if (!refresh) throw { __noRefreshToken: true };
        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refresh_token: refresh });
        await setSecureItem('access_token', data.access_token);
        // Compatibility with Prompt 2A: session refresh tokens rotate on every
        // use, so the new one must replace the stored one or the next refresh
        // would present a spent token. Legacy responses carry none; keep the old.
        if (typeof data.refresh_token === 'string' && data.refresh_token) {
          await setSecureItem('refresh_token', data.refresh_token);
        }
        original.headers.Authorization = `Bearer ${data.access_token}`;
        return api(original);
      } catch (refreshErr: any) {
        // Only clear the session when the server actually rejected the
        // refresh token (expired/revoked, or there wasn't one to send) —
        // that's `refreshErr.response` present, or the synthetic
        // `__noRefreshToken` marker above. A network-level failure reaching
        // /auth/refresh itself (no `.response` at all — e.g. connectivity
        // dropped in the moment between the original 401 and this retry)
        // must NOT log the user out: the access token might still be
        // perfectly valid, and force-logging-out here would strand someone
        // who's been working offline from their own cached data for no
        // reason but a momentary signal blip, and would require them to
        // find a connection just to log back in and get where they already
        // were. In that case we just fail this one request and leave the
        // session alone — the next successful request refreshes normally.
        const serverRejected = refreshErr?.__noRefreshToken || !!refreshErr?.response;
        if (serverRejected) {
          await deleteSecureItems(['access_token', 'refresh_token']);
          await AsyncStorage.removeItem('user');
          setCacheNamespace(null);
          // Prefer the ORIGINAL failing request's message — that's
          // requireAuth's own 401 body, which already includes
          // revocation_reason when an admin deactivated the account or its
          // access period ended (see backend/src/middleware/auth.ts). Fall
          // back to whatever /auth/refresh itself said, then a generic
          // line — better than the previous behaviour of silently clearing
          // the session with no explanation shown at all.
          const message =
            error.response?.data?.error ??
            refreshErr?.response?.data?.error ??
            'Your session has ended. Please log in again.';
          // Tell AuthContext the session is dead so it clears its in-memory
          // `user` state and RootNavigator swaps back to the Login screen.
          // (Previously this comment claimed a listener existed; it didn't —
          // see authEvents.ts for the fix and why it's needed.)
          emitForcedLogout(message);
        }
        return Promise.reject(error);
      }
    }

    // Outbox replay must never enqueue itself again. If connectivity drops
    // during a replay, reject so flushOutbox leaves the original item in place
    // for the next reconnect instead of replacing it with a duplicate entry.
    if (!shouldEnqueueOfflineWrite(original)) return Promise.reject(error);

    // ── Offline handling: only kicks in when the request never reached the
    //    server at all (no response object = network-level failure). Real
    //    server errors (4xx/5xx) are left alone and rejected normally. ──────────
    const isNetworkFailure = !error.response;
    if (isNetworkFailure && original) {
      if (method === 'get') {
        const cached = await cacheGet(buildOfflineCacheUrl(original.url ?? '', original.params as any, ((original.headers as any)?.get?.('x-school-code') ?? (original.headers as any)?.['x-school-code'] ?? (api.defaults.headers.common as any)?.['x-school-code']) as string | undefined), requestNamespace);
        if (cached) {
          return { data: cached.data, status: 200, statusText: 'OK (cached)', headers: {}, config: original, fromCache: true };
        }
        return Promise.reject(error);
      }

      // DELETE is never queued, on any URL. A queued delete would replay
      // later against whatever the record looks like *then*, not what the
      // person saw when they tapped delete — on a device that stayed
      // offline a while, someone else could have already changed or come
      // to depend on that record in the meantime, and the person who
      // queued the delete has no way to know it's still pending. Deletion
      // always requires a live round trip; the caller shows "you're
      // offline" and the person can retry once connected.
      if (method === 'delete') {
        return Promise.reject(error);
      }

      if (['post', 'put', 'patch'].includes(method)) {
        // Brainee (AI) requests are excluded from the outbox on purpose:
        // queuing "explain this topic" or "grade this essay" for silent
        // replay whenever connectivity returns would show the student a
        // stale, out-of-context answer later with no way to know it wasn't
        // live. These should just fail immediately and honestly instead —
        // the caller shows "You're offline" and the person tries again.
        //
        // /auth/ requests are excluded for a different reason: they need a
        // live round trip by nature (login/refresh verify a credential
        // against the server; logout revokes a token there; change-password
        // checks the old password there). Queuing a login attempt offline
        // used to silently "succeed" with a synthetic `{queued:true}` body
        // that had none of the fields (access_token, user, must_change_pw)
        // the caller needed — corrupting the signed-in session with
        // `undefined`s — and a queued logout could later replay under
        // whichever *different* user happened to be signed in on the same
        // device by the time it flushed. These now fail immediately and
        // honestly too, same as AI requests.
        //
        // Immediate-result workflows need the same treatment: the caller
        // needs the real response body right now, not a synthetic queued
        // stand-in. This includes Term-PIN gates and assessment submission:
        //   - POST /topics/:id/complete returns the actual summary/practice
        //     questions/assessment status the screen renders immediately —
        //     a queued `{queued:true}` has none of that.
        //   - POST /term-pins/redeem is a locked/unlocked gate check the
        //     student needs to know the true answer to right away (and it's
        //     single-use server-side — silently "succeeding" offline would
        //     tell the student their PIN worked when the server has never
        //     seen it, then fail for real once the queue flushes).
        //   - Student/admin account provisioning returns one-time credentials;
        //     promotion/restore and class-lock actions change role-scoped
        //     records; financial writes must be server-confirmed before being
        //     shown as paid/created; academic setup mutations must be confirmed
        //     before a form clears and a refreshed school list is expected.
        const url = original.url ?? '';
        if (
          url.startsWith('/ai/') || url.startsWith('/auth/') || url.startsWith('/report-submissions') ||
          /^\/learning\/topics\/[^/]+\/complete/.test(url) ||
          /^\/learning\/assessments(?:\?|$)/.test(url) ||
          /^\/learning\/assessments\/[^/]+\/submit(?:\?|$)/.test(url) ||
          /^\/learning\/questions(?:\?|$)/.test(url) ||
          /^\/students(?:\?|$)/.test(url) ||
          /^\/students\/[^/]+\/(?:promotion|restore)(?:\?|$)/.test(url) ||
          /^\/admin\/users(?:\/.*)?(?:\?|$)/.test(url) ||
          /^\/registrations(?:\/.*)?(?:\?|$)/.test(url) ||
          /^\/academic\/(?:terms|subjects)(?:\/[^/]+)?(?:\?|$)/.test(url) ||
          /^\/academic\/class-locks(?:\?|$)/.test(url) ||
          /^\/finance\/fee-items(?:\?|$)/.test(url) ||
          /^\/finance\/invoices(?:\?|$)/.test(url) ||
          /^\/finance\/invoices\/[^/]+\/status(?:\?|$)/.test(url) ||
          url.startsWith('/online-exams/') ||
          url.startsWith('/learning/term-pins/redeem')
        ) {
          return Promise.reject(error);
        }

        let parsedData: any = undefined;
        try { parsedData = typeof original.data === 'string' ? JSON.parse(original.data) : original.data; } catch { parsedData = original.data; }

        const originalHeaders = original.headers as any;
        const schoolCode =
          originalHeaders?.get?.('x-school-code') ??
          originalHeaders?.['x-school-code'] ??
          originalHeaders?.['X-School-Code'] ??
          (api.defaults.headers.common as any)?.['x-school-code'];
        // The idempotency key is part of the logical attendance write. Persist it
        // with the queued body so a retry/restart replays the exact same request.
        const idempotencyKey =
          originalHeaders?.get?.('Idempotency-Key') ??
          originalHeaders?.get?.('idempotency-key') ??
          originalHeaders?.['Idempotency-Key'] ??
          originalHeaders?.['idempotency-key'];
        const queuedHeaders = {
          ...(schoolCode ? { 'x-school-code': String(schoolCode) } : {}),
          ...(idempotencyKey ? { 'Idempotency-Key': String(idempotencyKey) } : {}),
        };
        const queued = await enqueueRequest({
          method: method as any,
          url: original.url ?? '',
          data: parsedData,
          ...(Object.keys(queuedHeaders).length ? { headers: queuedHeaders } : {}),
          // Attendance keeps the time the teacher chose the value, so a replay or retry can tell old from new.
          ...(typeof (original as any)._attendanceIntentAt === 'number' ? { intentAt: (original as any)._attendanceIntentAt } : {}),
        }, requestNamespace);

        // Best-effort synthetic response so calling screens don't have to special-case
        // every offline write. Messages get a realistic shape so they can render
        // immediately as "pending" instead of disappearing until sync.
        let body: any = { queued: true, queuedId: queued.id };
        if ((original.url ?? '').startsWith('/messages') && method === 'post') {
          body = {
            message: {
              id: `offline-${queued.id}`,
              sender_id: parsedData?.sender_id,
              recipient_id: parsedData?.recipient_id,
              body: parsedData?.body,
              context_type: parsedData?.context_type ?? 'general',
              context_id: parsedData?.context_id ?? null,
              created_at: new Date().toISOString(),
              is_read: false,
              pending: true,
            },
          };
        }
        return { data: body, status: 202, statusText: 'Queued (offline)', headers: {}, config: original, queuedOffline: true };
      }
    }

    return Promise.reject(error);
  },
);

// ── Outbox sync ────────────────────────────────────────────────────────────────
// Found live in QA Pass 10: both this module's own `subscribeConnectivity`
// listener below AND `OfflineBanner.tsx`'s listener call `flushOutbox()` on
// every reconnect event, with nothing to stop them running at the same time.
// Since the old implementation read the whole outbox into memory once up
// front, two concurrent calls both saw the same still-queued items and both
// dispatched them — for tables with a UNIQUE constraint (scores, attendance)
// the second copy just failed and was misreported as a dropped/invalid item,
// but for `messages` (no such constraint) this created a real duplicate row
// per queued message. Live-verified via a standalone repro against the real
// backend: one queued message → two concurrent `flushOutbox()` calls → two
// identical rows in `messages`. Fixed with an in-flight-promise guard so any
// number of concurrent callers (now, or any future caller added later)
// collapse into a single actual flush and all await the same result.
// Writes the server accepted this session whose local removal failed (per account).
// Never re-sent; only their removal is retried. In-memory only — see replayOutbox.
const acknowledgedSends = new Map<string, Set<string>>();

const inFlightFlushes = new Map<string, Promise<{ synced: number; failed: number; remaining: number }>>();

export async function flushOutbox(): Promise<{ synced: number; failed: number; remaining: number }> {
  const userNamespace = getCacheNamespace();
  const existing = inFlightFlushes.get(userNamespace);
  if (existing) return existing;

  // Keep cleanup outside the promise initializer. Referencing the promise
  // from its own initializer's finally block triggers TS2454 under the
  // mobile TypeScript project settings.
  const flushPromise = replayOutbox<QueuedRequest>({
    getQueue: () => getOutbox(userNamespace),
    send: async (item) => {
      const dispatch = async (queued: QueuedRequest) => {
        await api.request({
          method: queued.method,
          url: queued.url,
          data: queued.data,
          headers: queued.headers,
          _skipOfflineQueue: true,
          _cacheNamespace: userNamespace,
        } as any);
      };
      // Attendance is one value per student and term, so it is sent through the attendance lane, using the
      // stored copy and the newest intents at the moment of sending (not the snapshot this flush started with).
      if (item.url === '/attendance/bulk') {
        await sendQueuedAttendanceInOrder(item, {
          namespace: userNamespace,
          current: async (id) => (await getOutbox(userNamespace)).find((queued) => queued.id === id) ?? null,
          intents: () => getAttendanceIntents(userNamespace),
          send: dispatch,
        });
        return;
      }
      await dispatch(item);
    },
    remove: (id) => removeFromOutbox(id, userNamespace),
    acknowledged: (acknowledgedSends.get(userNamespace) ?? acknowledgedSends.set(userNamespace, new Set()).get(userNamespace)!),
    // Do not continue replaying account A's queue after the app has
    // switched to account B (or signed out) while this flush was running.
    isStillCurrent: () => getCacheNamespace() === userNamespace,
    // Permanent rejections (400/403/404/409/422…) are kept, with the server's
    // reason, in a failed-writes list the teacher can see — never dropped and
    // never retried automatically.
    quarantine: async (item, failure) => { await addFailedWrite(item, failure, userNamespace); },
    isSuppressed: async item => {
      if (item.url !== '/attendance/bulk') return false;
      const key = (item.headers as any)?.['Idempotency-Key'] ?? (item.headers as any)?.['idempotency-key'];
      return typeof key === 'string' && key.length > 0 ? isAttendanceRequestResolutionPending(userNamespace, key) : false;
    },
  });

  inFlightFlushes.set(userNamespace, flushPromise);
  try {
    return await flushPromise;
  } finally {
    if (inFlightFlushes.get(userNamespace) === flushPromise) {
      inFlightFlushes.delete(userNamespace);
    }
  }
}

// Auto-sync whenever connectivity comes back.
subscribeConnectivity((online) => {
  if (online) flushOutbox().catch(() => {});
});

export default api;
