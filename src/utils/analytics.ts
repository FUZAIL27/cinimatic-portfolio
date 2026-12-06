export interface VisitRecord {
  id: string;
  visitorId: string;
  sessionId: string;
  timestamp: string;
  istDate: string;
  istTime: string;
  istDateKey: string;
  path: string;
  referrer: string;
  device: 'Mobile' | 'Tablet' | 'Desktop';
  browser: string;
  os: string;
  screen: string;
  location: string;
  mode: string;
}

export interface ResumeEventRecord {
  id: string;
  visitorId: string;
  sessionId: string;
  timestamp: string;
  istDate: string;
  istTime: string;
  istDateKey: string;
  actionType: 'pdf_download' | 'print_preview' | 'resume_view';
  label: string;
  location: string;
  device: 'Mobile' | 'Tablet' | 'Desktop';
  browser: string;
  os: string;
  referrer: string;
}

export interface GA4EventLog {
  id: string;
  name: string;
  istDate: string;
  istTime: string;
  params: Record<string, string | number | boolean>;
  sentToGoogle: boolean;
}

export interface AnalyticsSnapshot {
  storageMode: 'redis' | 'memory' | 'local';
  detectedRedisKeys?: string[];
  totalVisits: number;
  uniqueVisitors: number;
  totalDownloads: number;
  visits: VisitRecord[];
  resumeEvents: ResumeEventRecord[];
  gaEvents: GA4EventLog[];
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const STORAGE_KEYS = {
  VISITOR_ID: 'fa_portfolio_vid',
  SESSION_ID: 'fa_portfolio_sid',
  SESSION_VISIT_LOGGED: 'fa_portfolio_visit_logged',
  LOCAL_VISITS: 'fa_portfolio_local_visits',
  LOCAL_RESUME_EVENTS: 'fa_portfolio_local_resumes',
  LOCAL_GA_EVENTS: 'fa_portfolio_ga_events',
  GA_OVERRIDE_ID: 'fa_portfolio_ga_id',
  ADMIN_TOKEN: 'fa_portfolio_admin_token',
};

const MAX_STORED_ITEMS = 300;
let gaInitializedForId: string | null = null;

/**
 * Formats any Date/ISO string strictly into India Standard Time (IST - Asia/Kolkata).
 */
export function formatIST(input: Date | string = new Date()) {
  const date = typeof input === 'string' ? new Date(input) : input;

  const istDate = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const istTimeRaw = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);

  const istDateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  const istTime = `${istTimeRaw.toUpperCase()} IST`;

  return {
    istDate,
    istTime,
    istDateKey,
    full: `${istDate} • ${istTime}`,
  };
}

function getOrCreateVisitorId(): string {
  try {
    let vid = localStorage.getItem(STORAGE_KEYS.VISITOR_ID);
    if (!vid) {
      vid = `V-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      localStorage.setItem(STORAGE_KEYS.VISITOR_ID, vid);
    }
    return vid;
  } catch {
    return `V-${Date.now().toString(36).toUpperCase()}`;
  }
}

function getOrCreateSessionId(): string {
  try {
    let sid = sessionStorage.getItem(STORAGE_KEYS.SESSION_ID);
    if (!sid) {
      sid = `S-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      sessionStorage.setItem(STORAGE_KEYS.SESSION_ID, sid);
    }
    return sid;
  } catch {
    return `S-${Date.now().toString(36).toUpperCase()}`;
  }
}

function getClientMetadata() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const lower = ua.toLowerCase();
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const height = typeof window !== 'undefined' ? window.innerHeight : 720;

  let device: 'Mobile' | 'Tablet' | 'Desktop' = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua) || (width >= 768 && width < 1024)) {
    device = 'Tablet';
  } else if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua) || width < 768) {
    device = 'Mobile';
  }

  let browser = 'Browser';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';
  else if (lower.includes('firefox/')) browser = 'Firefox';

  let os = 'Unknown OS';
  if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('android')) os = 'Android';
  else if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ios')) os = 'iOS';
  else if (lower.includes('mac os') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('linux')) os = 'Linux';

  let referrer = 'Direct';
  try {
    if (document.referrer) {
      const url = new URL(document.referrer);
      if (url.hostname && url.hostname !== window.location.hostname) {
        referrer = url.hostname.replace(/^www\./, '');
      }
    }
  } catch {
    referrer = 'Direct';
  }

  return {
    device,
    browser,
    os,
    screen: `${width}x${height}`,
    referrer,
    path: typeof window !== 'undefined' ? window.location.pathname : '/',
  };
}

function readLocalList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function prependLocalList<T>(key: string, item: T) {
  try {
    const list = readLocalList<T>(key);
    list.unshift(item);
    if (list.length > MAX_STORED_ITEMS) {
      list.length = MAX_STORED_ITEMS;
    }
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

const DEFAULT_GA_MEASUREMENT_ID = 'G-CSWL5VS04L';

/**
 * Resolves configured Google Analytics 4 Measurement ID (env first, then runtime override, then built-in default).
 */
export function getConfiguredGAMeasurementId(): string {
  const envId = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
  if (envId) return envId;
  try {
    const stored = (localStorage.getItem(STORAGE_KEYS.GA_OVERRIDE_ID) || '').trim();
    if (stored) return stored;
  } catch {
    // ignore
  }
  return DEFAULT_GA_MEASUREMENT_ID;
}

export function setRuntimeGAMeasurementId(id: string) {
  const cleaned = id.trim();
  try {
    if (cleaned) {
      localStorage.setItem(STORAGE_KEYS.GA_OVERRIDE_ID, cleaned);
      initGoogleAnalytics(cleaned);
    } else {
      localStorage.removeItem(STORAGE_KEYS.GA_OVERRIDE_ID);
    }
  } catch {
    // ignore
  }
}

/**
 * Dynamically initializes Google Analytics 4 (gtag.js) if a Measurement ID is configured.
 */
export function initGoogleAnalytics(overrideId?: string) {
  if (typeof window === 'undefined') return;
  const measurementId = (overrideId || getConfiguredGAMeasurementId()).trim();
  if (!measurementId || !/^G-[A-Z0-9]+$/i.test(measurementId)) return;
  if (gaInitializedForId === measurementId) return;

  gaInitializedForId = measurementId;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
    window.gtag('js', new Date());
  }
  window.gtag('config', measurementId, {
    send_page_view: false, // Sent explicitly with IST metadata
  });

  const existingScript = document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}"]`);
  const scriptId = 'ga4-gtag-script';
  if (!existingScript && !document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }
}

/**
 * Emits a Google Analytics 4 event and logs it locally for the private admin stream.
 */
export function trackGAEvent(
  eventName: string,
  params: Record<string, string | number | boolean> = {}
) {
  const now = new Date();
  const { istDate, istTime } = formatIST(now);
  const measurementId = getConfiguredGAMeasurementId();
  let sentToGoogle = false;

  const enrichedParams: Record<string, string | number | boolean> = {
    ...params,
    ist_date: istDate,
    ist_time: istTime,
  };

  if (measurementId && typeof window !== 'undefined') {
    initGoogleAnalytics(measurementId);
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, enrichedParams);
      sentToGoogle = true;
    }
  }

  const logEntry: GA4EventLog = {
    id: `ga_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: eventName,
    istDate,
    istTime,
    params: enrichedParams,
    sentToGoogle,
  };
  prependLocalList(STORAGE_KEYS.LOCAL_GA_EVENTS, logEntry);
}

/**
 * Silently records a portfolio page visit once per browser session.
 * Never exposes UI or counts to public visitors.
 */
export async function trackSiteVisit(activeMode: string) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/admin' || window.location.pathname === '/login') {
    return;
  }

  initGoogleAnalytics();

  try {
    if (sessionStorage.getItem(STORAGE_KEYS.SESSION_VISIT_LOGGED) === '1') {
      return;
    }
    sessionStorage.setItem(STORAGE_KEYS.SESSION_VISIT_LOGGED, '1');
  } catch {
    // continue even if sessionStorage is restricted
  }

  const now = new Date();
  const { istDate, istTime, istDateKey } = formatIST(now);
  const visitorId = getOrCreateVisitorId();
  const sessionId = getOrCreateSessionId();
  const meta = getClientMetadata();

  const localVisit: VisitRecord = {
    id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    visitorId,
    sessionId,
    timestamp: now.toISOString(),
    istDate,
    istTime,
    istDateKey,
    path: meta.path,
    referrer: meta.referrer,
    device: meta.device,
    browser: meta.browser,
    os: meta.os,
    screen: meta.screen,
    location: 'India (IST)',
    mode: activeMode,
  };

  prependLocalList(STORAGE_KEYS.LOCAL_VISITS, localVisit);

  trackGAEvent('page_view', {
    page_path: meta.path,
    experience_mode: activeMode,
    device_type: meta.device,
    referrer: meta.referrer,
  });

  try {
    await fetch('/api/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        eventType: 'visit',
        visitorId,
        sessionId,
        path: meta.path,
        referrer: meta.referrer,
        device: meta.device,
        browser: meta.browser,
        os: meta.os,
        screen: meta.screen,
        mode: activeMode,
      }),
    });
  } catch {
    // Silent fallback when running locally without serverless functions
  }
}

/**
 * Silently records resume views, PDF downloads, and printable saves in IST.
 */
export async function trackResumeEvent(
  actionType: 'pdf_download' | 'print_preview' | 'resume_view',
  label: string
) {
  if (typeof window === 'undefined') return;

  const now = new Date();
  const { istDate, istTime, istDateKey } = formatIST(now);
  const visitorId = getOrCreateVisitorId();
  const sessionId = getOrCreateSessionId();
  const meta = getClientMetadata();

  const localRecord: ResumeEventRecord = {
    id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    visitorId,
    sessionId,
    timestamp: now.toISOString(),
    istDate,
    istTime,
    istDateKey,
    actionType,
    label,
    location: 'India (IST)',
    device: meta.device,
    browser: meta.browser,
    os: meta.os,
    referrer: meta.referrer,
  };

  prependLocalList(STORAGE_KEYS.LOCAL_RESUME_EVENTS, localRecord);

  trackGAEvent(actionType === 'resume_view' ? 'resume_view' : 'resume_download', {
    event_category: 'resume',
    event_label: label,
    action_type: actionType,
    file_name: 'Fuzail_Ahmed_Resume.pdf',
    device_type: meta.device,
  });

  try {
    await fetch('/api/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        eventType: actionType === 'resume_view' ? 'resume_view' : 'resume_download',
        actionType,
        label,
        visitorId,
        sessionId,
        device: meta.device,
        browser: meta.browser,
        os: meta.os,
        referrer: meta.referrer,
      }),
    });
  } catch {
    // Silent fallback
  }
}

async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const hashBuf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// SHA-256 of default local dev passphrase (used ONLY when /api/analytics is unavailable in Vite dev)
const DEFAULT_LOCAL_PASS_HASH = 'a2fb2e62be614421867fd17a7dde656d0968007d1e16f72bc24a367e00096a92';

/**
 * Authenticates admin against Vercel Serverless Function (/api/analytics?action=login),
 * falling back to local digest check only if the serverless endpoint is not mounted (e.g. `vite dev`).
 */
export async function loginAdmin(
  username: string,
  password: string,
  rememberMe: boolean
): Promise<{ ok: boolean; error?: string }> {
  const cleanUser = username.trim().toLowerCase();
  const cleanPass = password.trim();

  if (!cleanUser || !cleanPass) {
    return { ok: false, error: 'Please enter both username and password.' };
  }

  try {
    const res = await fetch('/api/analytics?action=login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cleanUser, password: cleanPass }),
    });

    if (res.status === 401) {
      return { ok: false, error: 'Invalid username or password.' };
    }

    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (data.ok && data.token) {
        saveAdminToken(data.token, rememberMe);
        return { ok: true };
      }
      return { ok: false, error: data.error || 'Authentication failed.' };
    }
  } catch {
    // Fallback below only when serverless API is unavailable (local vite dev)
  }

  // Local dev fallback (when running `npm run dev` without Vercel Functions)
  const allowedUsers = ['fuzail', 'fuzailahmed2702@gmail.com', 'admin'];
  const envPass = (import.meta.env.VITE_ADMIN_PASSWORD || '').trim();
  let passValid = false;

  if (envPass) {
    passValid = cleanPass === envPass;
  } else {
    const hash = await sha256Hex(cleanPass);
    passValid = hash === DEFAULT_LOCAL_PASS_HASH;
  }

  if (allowedUsers.includes(cleanUser) && passValid) {
    saveAdminToken(`local-session-${Date.now()}`, rememberMe);
    return { ok: true };
  }

  return { ok: false, error: 'Invalid username or password.' };
}

function saveAdminToken(token: string, rememberMe: boolean) {
  try {
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN, token);
    if (rememberMe) {
      localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN, token);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ADMIN_TOKEN);
    }
  } catch {
    // ignore
  }
}

export function getAdminToken(): string | null {
  try {
    const token =
      sessionStorage.getItem(STORAGE_KEYS.ADMIN_TOKEN) ||
      localStorage.getItem(STORAGE_KEYS.ADMIN_TOKEN);

    if (!token) return null;

    // Never reuse a local-only fallback session on deployed production/preview domains
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (token.startsWith('local-session-') && !isLocalHost) {
      logoutAdmin();
      return null;
    }

    return token;
  } catch {
    return null;
  }
}

export function logoutAdmin() {
  try {
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.ADMIN_TOKEN);
  } catch {
    // ignore
  }
}

/**
 * Fetches server + local analytics snapshot strictly for authenticated Admin sessions.
 */
export async function fetchAdminAnalytics(): Promise<AnalyticsSnapshot> {
  const token = getAdminToken();
  const localVisits = readLocalList<VisitRecord>(STORAGE_KEYS.LOCAL_VISITS);
  const localResumes = readLocalList<ResumeEventRecord>(STORAGE_KEYS.LOCAL_RESUME_EVENTS);
  const gaEvents = readLocalList<GA4EventLog>(STORAGE_KEYS.LOCAL_GA_EVENTS);

  if (token && !token.startsWith('local-session-')) {
    try {
      const res = await fetch('/api/analytics', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401) {
        logoutAdmin();
        throw new Error('SESSION_EXPIRED');
      }

      if (res.ok) {
        const data = (await res.json()) as {
          ok: boolean;
          storageMode: 'redis' | 'memory';
          detectedRedisKeys?: string[];
          totalVisits: number;
          uniqueVisitors: number;
          totalDownloads: number;
          visits: VisitRecord[];
          resumeEvents: ResumeEventRecord[];
        };

        if (data.ok) {
          const serverVisits = data.visits || [];
          const serverResumes = data.resumeEvents || [];

          let visits = serverVisits;
          let resumeEvents = serverResumes;

          // If Redis is not yet connected (temporary serverless memory), merge local cache by session so owner logs aren't lost on cold start
          if (data.storageMode === 'memory') {
            const seenSessions = new Set(serverVisits.map((v) => v.sessionId));
            const mergedVisits = [...serverVisits];
            localVisits.forEach((lv) => {
              if (!seenSessions.has(lv.sessionId)) {
                seenSessions.add(lv.sessionId);
                mergedVisits.push(lv);
              }
            });
            visits = mergedVisits.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

            const seenResumeKeys = new Set(
              serverResumes.map(
                (r) => `${r.sessionId}:${r.actionType}:${r.label}:${Math.floor(Date.parse(r.timestamp) / 10000)}`
              )
            );
            const mergedResumes = [...serverResumes];
            localResumes.forEach((lr) => {
              const key = `${lr.sessionId}:${lr.actionType}:${lr.label}:${Math.floor(Date.parse(lr.timestamp) / 10000)}`;
              if (!seenResumeKeys.has(key)) {
                seenResumeKeys.add(key);
                mergedResumes.push(lr);
              }
            });
            resumeEvents = mergedResumes.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
          }

          const uniqueSet = new Set(visits.map((v) => v.visitorId));
          const computedDownloads = resumeEvents.filter((r) => r.actionType !== 'resume_view').length;

          return {
            storageMode: data.storageMode,
            detectedRedisKeys: data.detectedRedisKeys || [],
            totalVisits:
              data.storageMode === 'redis'
                ? Math.max(data.totalVisits, visits.length)
                : Math.max(data.totalVisits, visits.length),
            uniqueVisitors:
              data.storageMode === 'redis'
                ? Math.max(data.uniqueVisitors, uniqueSet.size)
                : uniqueSet.size,
            totalDownloads:
              data.storageMode === 'redis'
                ? Math.max(data.totalDownloads, computedDownloads)
                : computedDownloads,
            visits,
            resumeEvents,
            gaEvents,
          };
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'SESSION_EXPIRED') {
        throw err;
      }
    }
  }

  const uniqueLocal = new Set(localVisits.map((v) => v.visitorId));
  return {
    storageMode: 'local',
    totalVisits: localVisits.length,
    uniqueVisitors: uniqueLocal.size,
    totalDownloads: localResumes.filter((r) => r.actionType !== 'resume_view').length,
    visits: localVisits,
    resumeEvents: localResumes,
    gaEvents,
  };
}

export async function clearAdminAnalytics(): Promise<void> {
  const token = getAdminToken();
  try {
    localStorage.removeItem(STORAGE_KEYS.LOCAL_VISITS);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_RESUME_EVENTS);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_GA_EVENTS);
  } catch {
    // ignore
  }

  if (token && !token.startsWith('local-session-')) {
    try {
      await fetch('/api/analytics', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // ignore
    }
  }
}
