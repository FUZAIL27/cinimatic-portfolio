import { createHmac, timingSafeEqual } from 'node:crypto';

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

interface MemoryStore {
  visits: VisitRecord[];
  resumeEvents: ResumeEventRecord[];
  uniqueVisitorIds: string[];
  totalVisits: number;
  totalDownloads: number;
}

declare global {
  var __portfolioAnalyticsStore: MemoryStore | undefined;
}

function getMemoryStore(): MemoryStore {
  if (!globalThis.__portfolioAnalyticsStore) {
    globalThis.__portfolioAnalyticsStore = {
      visits: [],
      resumeEvents: [],
      uniqueVisitorIds: [],
      totalVisits: 0,
      totalDownloads: 0,
    };
  }
  return globalThis.__portfolioAnalyticsStore;
}

function formatIST(date: Date = new Date()) {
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

  return {
    istDate,
    istTime: `${istTimeRaw.toUpperCase()} IST`,
    istDateKey,
  };
}

function getAdminConfig() {
  const username = (process.env.ADMIN_USERNAME || 'fuzail').trim();
  const password = (process.env.ADMIN_PASSWORD || 'Fuzail@2026').trim();
  const secret = (process.env.ANALYTICS_SECRET || password || 'fuzail-portfolio-secret').trim();
  return { username, password, secret };
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function signToken(username: string, secret: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 1000 * 60 * 60 * 12; // 12 hours
  const payload = Buffer.from(JSON.stringify({ u: username, exp: expiresAt })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyToken(token: string | null, secret: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  if (!safeCompare(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getRedisConfig() {
  let url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  let token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  // Also support prefixed Vercel Marketplace env vars (e.g. STORAGE_KV_REST_API_URL / STORAGE_REST_API_URL / MYDB_REDIS_REST_URL)
  if (!url || !token) {
    for (const [key, val] of Object.entries(process.env)) {
      if (!val) continue;
      if (key.endsWith('_KV_REST_API_URL')) {
        const prefix = key.slice(0, -'_KV_REST_API_URL'.length);
        const matchingToken = process.env[`${prefix}_KV_REST_API_TOKEN`];
        if (matchingToken) {
          url = val;
          token = matchingToken;
          break;
        }
      }
      if (key.endsWith('_REDIS_REST_URL')) {
        const prefix = key.slice(0, -'_REDIS_REST_URL'.length);
        const matchingToken = process.env[`${prefix}_REDIS_REST_TOKEN`];
        if (matchingToken) {
          url = val;
          token = matchingToken;
          break;
        }
      }
      if (key.endsWith('_REST_API_URL')) {
        const prefix = key.slice(0, -'_REST_API_URL'.length);
        const matchingToken = process.env[`${prefix}_REST_API_TOKEN`];
        if (matchingToken) {
          url = val;
          token = matchingToken;
          break;
        }
      }
    }
  }

  if (url && token) {
    return { url: url.replace(/\/$/, ''), token };
  }
  return null;
}

async function redisPipeline(commands: (string | number)[][]) {
  const cfg = getRedisConfig();
  if (!cfg) return null;
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });
  if (!res.ok) {
    throw new Error(`Redis error: ${res.status}`);
  }
  return (await res.json()) as { result: unknown }[];
}

function extractLocation(request: Request): string {
  const cityRaw = request.headers.get('x-vercel-ip-city');
  const region = request.headers.get('x-vercel-ip-country-region');
  const country = request.headers.get('x-vercel-ip-country');

  const parts: string[] = [];
  if (cityRaw) {
    try {
      parts.push(decodeURIComponent(cityRaw));
    } catch {
      parts.push(cityRaw);
    }
  }
  if (region && region !== cityRaw) parts.push(region);
  if (country) parts.push(country);

  return parts.length > 0 ? parts.join(', ') : 'Local / Unknown';
}

function parseUserAgent(ua: string): {
  device: 'Mobile' | 'Tablet' | 'Desktop';
  browser: string;
  os: string;
} {
  const lower = ua.toLowerCase();
  let device: 'Mobile' | 'Tablet' | 'Desktop' = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    device = 'Tablet';
  } else if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) {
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

  return { device, browser, os };
}

function sanitizeString(val: unknown, maxLen = 160, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen) || fallback;
}

export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || 'track';
  const { username, password, secret } = getAdminConfig();

  if (action === 'login') {
    try {
      const body = (await request.json()) as { username?: string; password?: string };
      const inputUser = sanitizeString(body.username, 120);
      const inputPass = sanitizeString(body.password, 120);

      const userOk =
        safeCompare(inputUser.toLowerCase(), username.toLowerCase()) ||
        safeCompare(inputUser.toLowerCase(), 'fuzailahmed2702@gmail.com');
      const passOk = safeCompare(inputPass, password);

      if (!userOk || !passOk) {
        return Response.json({ ok: false, error: 'Invalid credentials' }, { status: 401 });
      }

      const { token, expiresAt } = signToken(username, secret);
      return Response.json({ ok: true, token, expiresAt });
    } catch {
      return Response.json({ ok: false, error: 'Bad request' }, { status: 400 });
    }
  }

  // Silent visitor & resume tracking
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const eventType = sanitizeString(body.eventType, 40, 'visit');
    const visitorId = sanitizeString(body.visitorId, 64, `v_${Date.now()}`);
    const sessionId = sanitizeString(body.sessionId, 64, `s_${Date.now()}`);
    const now = new Date();
    const { istDate, istTime, istDateKey } = formatIST(now);
    const location = extractLocation(request);
    const ua = request.headers.get('user-agent') || '';
    const parsedUA = parseUserAgent(ua);
    const device = (['Mobile', 'Tablet', 'Desktop'].includes(String(body.device))
      ? String(body.device)
      : parsedUA.device) as 'Mobile' | 'Tablet' | 'Desktop';
    const browser = sanitizeString(body.browser, 40, parsedUA.browser);
    const os = sanitizeString(body.os, 40, parsedUA.os);
    const referrer = sanitizeString(body.referrer, 160, 'Direct');

    const redis = getRedisConfig();

    if (eventType === 'visit') {
      const visit: VisitRecord = {
        id: `vis_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        visitorId,
        sessionId,
        timestamp: now.toISOString(),
        istDate,
        istTime,
        istDateKey,
        path: sanitizeString(body.path, 120, '/'),
        referrer,
        device,
        browser,
        os,
        screen: sanitizeString(body.screen, 32, 'Unknown'),
        location,
        mode: sanitizeString(body.mode, 32, 'cinematic'),
      };

      if (redis) {
        await redisPipeline([
          ['LPUSH', 'portfolio:visits', JSON.stringify(visit)],
          ['LTRIM', 'portfolio:visits', 0, 1999],
          ['INCR', 'portfolio:visit_count'],
          ['SADD', 'portfolio:unique_visitors', visitorId],
        ]);
      } else {
        const mem = getMemoryStore();
        mem.visits.unshift(visit);
        if (mem.visits.length > 500) mem.visits.length = 500;
        mem.totalVisits += 1;
        if (!mem.uniqueVisitorIds.includes(visitorId)) {
          mem.uniqueVisitorIds.push(visitorId);
        }
      }
      return Response.json({ ok: true, visit });
    }

    if (eventType === 'resume_download' || eventType === 'resume_view') {
      const rawAction = sanitizeString(body.actionType, 40, 'pdf_download');
      const actionType: ResumeEventRecord['actionType'] =
        eventType === 'resume_view'
          ? 'resume_view'
          : rawAction === 'print_preview'
            ? 'print_preview'
            : 'pdf_download';

      const record: ResumeEventRecord = {
        id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        visitorId,
        sessionId,
        timestamp: now.toISOString(),
        istDate,
        istTime,
        istDateKey,
        actionType,
        label: sanitizeString(body.label, 80, 'Direct PDF Download'),
        location,
        device,
        browser,
        os,
        referrer,
      };

      if (redis) {
        const cmds: (string | number)[][] = [
          ['LPUSH', 'portfolio:resume_events', JSON.stringify(record)],
          ['LTRIM', 'portfolio:resume_events', 0, 1999],
        ];
        if (actionType !== 'resume_view') {
          cmds.push(['INCR', 'portfolio:resume_download_count']);
        }
        await redisPipeline(cmds);
      } else {
        const mem = getMemoryStore();
        mem.resumeEvents.unshift(record);
        if (mem.resumeEvents.length > 500) mem.resumeEvents.length = 500;
        if (actionType !== 'resume_view') {
          mem.totalDownloads += 1;
        }
      }
      return Response.json({ ok: true, record });
    }

    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
}

export async function GET(request: Request): Promise<Response> {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const { secret } = getAdminConfig();

  if (!verifyToken(token, secret)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const detectedRedisKeys = Object.keys(process.env).filter(
    (k) =>
      k.includes('REST_API') ||
      k.includes('REDIS') ||
      k.includes('KV_') ||
      k.startsWith('STORAGE_')
  );

  const redis = getRedisConfig();
  if (redis) {
    try {
      const results = await redisPipeline([
        ['LRANGE', 'portfolio:visits', 0, 1999],
        ['LRANGE', 'portfolio:resume_events', 0, 1999],
        ['GET', 'portfolio:visit_count'],
        ['SCARD', 'portfolio:unique_visitors'],
        ['GET', 'portfolio:resume_download_count'],
      ]);

      const rawVisits = (results?.[0]?.result as string[]) || [];
      const rawResumes = (results?.[1]?.result as string[]) || [];
      const visits: VisitRecord[] = rawVisits
        .map((item) => {
          try {
            return JSON.parse(item) as VisitRecord;
          } catch {
            return null;
          }
        })
        .filter((v): v is VisitRecord => v !== null);

      const resumeEvents: ResumeEventRecord[] = rawResumes
        .map((item) => {
          try {
            return JSON.parse(item) as ResumeEventRecord;
          } catch {
            return null;
          }
        })
        .filter((r): r is ResumeEventRecord => r !== null);

      return Response.json({
        ok: true,
        storageMode: 'redis',
        detectedRedisKeys,
        totalVisits: Number(results?.[2]?.result || visits.length),
        uniqueVisitors: Number(results?.[3]?.result || 0),
        totalDownloads: Number(
          results?.[4]?.result ||
            resumeEvents.filter((r) => r.actionType !== 'resume_view').length
        ),
        visits,
        resumeEvents,
      });
    } catch {
      return Response.json({ ok: false, error: 'Storage read error' }, { status: 500 });
    }
  }

  const mem = getMemoryStore();
  return Response.json({
    ok: true,
    storageMode: 'memory',
    detectedRedisKeys,
    totalVisits: mem.totalVisits,
    uniqueVisitors: mem.uniqueVisitorIds.length,
    totalDownloads: mem.totalDownloads,
    visits: mem.visits,
    resumeEvents: mem.resumeEvents,
  });
}

export async function DELETE(request: Request): Promise<Response> {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const { secret } = getAdminConfig();

  if (!verifyToken(token, secret)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const redis = getRedisConfig();
  if (redis) {
    await redisPipeline([
      ['DEL', 'portfolio:visits'],
      ['DEL', 'portfolio:resume_events'],
      ['DEL', 'portfolio:visit_count'],
      ['DEL', 'portfolio:unique_visitors'],
      ['DEL', 'portfolio:resume_download_count'],
    ]);
  } else {
    globalThis.__portfolioAnalyticsStore = {
      visits: [],
      resumeEvents: [],
      uniqueVisitorIds: [],
      totalVisits: 0,
      totalDownloads: 0,
    };
  }

  return Response.json({ ok: true });
}
