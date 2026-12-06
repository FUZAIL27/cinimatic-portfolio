import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  RefreshCw,
  LogOut,
  Users,
  FileDown,
  Activity,
  Clock,
  Globe,
  Monitor,
  Smartphone,
  Tablet,
  Download,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  ExternalLink,
  Search,
  ShieldCheck,
  TrendingUp,
  Calendar,
  ArrowRight,
} from 'lucide-react';
import {
  formatIST,
  loginAdmin,
  getAdminToken,
  logoutAdmin,
  fetchAdminAnalytics,
  clearAdminAnalytics,
  getConfiguredGAMeasurementId,
  setRuntimeGAMeasurementId,
  type AnalyticsSnapshot,
} from '../../utils/analytics';

interface AdminAnalyticsPageProps {
  onBackToPortfolio: () => void;
}

type DashboardTab = 'overview' | 'resumes' | 'visitors';
type ResumeFilter = 'all' | 'downloads' | 'views';

export const AdminAnalyticsPage: React.FC<AdminAnalyticsPageProps> = ({
  onBackToPortfolio,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => Boolean(getAdminToken()));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [resumeFilter, setResumeFilter] = useState<ResumeFilter>('all');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const detailsSectionRef = useRef<HTMLDivElement>(null);

  const jumpToDetails = useCallback(
    (
      tab: DashboardTab,
      options?: { resumeFilter?: ResumeFilter; dateKey?: string }
    ) => {
      setActiveTab(tab);
      if (options?.resumeFilter) {
        setResumeFilter(options.resumeFilter);
      }
      setSelectedDateKey(options?.dateKey ?? 'all');
      setTimeout(() => {
        detailsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    },
    []
  );

  const [liveIST, setLiveIST] = useState(() => formatIST(new Date()));
  const [gaIdInput, setGaIdInput] = useState(() => getConfiguredGAMeasurementId());
  const [gaSavedNotice, setGaSavedNotice] = useState(false);

  // Live India Standard Time clock
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveIST(formatIST(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadAnalytics = useCallback(async () => {
    setIsLoadingData(true);
    setDataError(null);
    try {
      const data = await fetchAdminAnalytics();
      setSnapshot(data);
    } catch (err) {
      if (err instanceof Error && err.message === 'SESSION_EXPIRED') {
        setIsAuthenticated(false);
        setAuthError('Your session expired. Please sign in again.');
      } else {
        setDataError('Unable to load analytics data.');
      }
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      void loadAnalytics();
    }
  }, [isAuthenticated, loadAnalytics]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsLoggingIn(true);
    try {
      const res = await loginAdmin(username, password, rememberMe);
      if (res.ok) {
        setIsAuthenticated(true);
        setPassword('');
      } else {
        setAuthError(res.error || 'Invalid login credentials.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    logoutAdmin();
    setIsAuthenticated(false);
    setSnapshot(null);
  };

  const handleSaveGAId = (e: React.FormEvent) => {
    e.preventDefault();
    setRuntimeGAMeasurementId(gaIdInput);
    setGaSavedNotice(true);
    setTimeout(() => setGaSavedNotice(false), 3000);
  };

  const handleClearLogs = async () => {
    await clearAdminAnalytics();
    setConfirmClear(false);
    await loadAnalytics();
  };

  const handleExportCSV = () => {
    if (!snapshot) return;
    const rows: string[] = [
      'Type,IST Date,IST Time,Action / Path,Location,Device,Browser,OS,Referrer,Visitor ID',
    ];

    snapshot.resumeEvents.forEach((r) => {
      rows.push(
        [
          `RESUME:${r.actionType}`,
          `"${r.istDate}"`,
          `"${r.istTime}"`,
          `"${r.label}"`,
          `"${r.location}"`,
          r.device,
          r.browser,
          r.os,
          `"${r.referrer}"`,
          r.visitorId,
        ].join(',')
      );
    });

    snapshot.visits.forEach((v) => {
      rows.push(
        [
          'SITE_VISIT',
          `"${v.istDate}"`,
          `"${v.istTime}"`,
          `"${v.path} (${v.mode})"`,
          `"${v.location}"`,
          v.device,
          v.browser,
          v.os,
          `"${v.referrer}"`,
          v.visitorId,
        ].join(',')
      );
    });

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fuzail-portfolio-analytics-${liveIST.istDateKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Aggregated metrics
  const metrics = useMemo(() => {
    if (!snapshot) {
      return {
        todayVisits: 0,
        todayDownloads: 0,
        pdfDownloads: 0,
        printPreviews: 0,
        resumeViews: 0,
        conversionRate: '0.0',
        deviceCounts: { Desktop: 0, Mobile: 0, Tablet: 0 },
        topReferrers: [] as [string, number][],
        dailySeries: [] as { dateKey: string; label: string; visits: number; downloads: number }[],
        dateSummaries: [] as {
          dateKey: string;
          istDate: string;
          visits: number;
          uniqueVisitors: number;
          downloads: number;
          views: number;
        }[],
      };
    }

    const todayKey = liveIST.istDateKey;
    const todayVisits = snapshot.visits.filter((v) => v.istDateKey === todayKey).length;
    const downloadsOnly = snapshot.resumeEvents.filter((r) => r.actionType !== 'resume_view');
    const todayDownloads = downloadsOnly.filter((r) => r.istDateKey === todayKey).length;
    const pdfDownloads = snapshot.resumeEvents.filter((r) => r.actionType === 'pdf_download').length;
    const printPreviews = snapshot.resumeEvents.filter((r) => r.actionType === 'print_preview').length;
    const resumeViews = snapshot.resumeEvents.filter((r) => r.actionType === 'resume_view').length;

    const denom = Math.max(snapshot.uniqueVisitors, snapshot.totalVisits > 0 ? 1 : 0);
    const conversionRate = denom > 0 ? ((snapshot.totalDownloads / denom) * 100).toFixed(1) : '0.0';

    const deviceCounts = { Desktop: 0, Mobile: 0, Tablet: 0 };
    const refMap = new Map<string, number>();

    const dateMap = new Map<
      string,
      {
        dateKey: string;
        istDate: string;
        visits: number;
        visitorIds: Set<string>;
        downloads: number;
        views: number;
      }
    >();

    const ensureDateBucket = (dateKey: string, istDate: string) => {
      let bucket = dateMap.get(dateKey);
      if (!bucket) {
        bucket = {
          dateKey,
          istDate,
          visits: 0,
          visitorIds: new Set<string>(),
          downloads: 0,
          views: 0,
        };
        dateMap.set(dateKey, bucket);
      }
      return bucket;
    };

    snapshot.visits.forEach((v) => {
      if (v.device in deviceCounts) {
        deviceCounts[v.device] += 1;
      }
      const ref = v.referrer || 'Direct';
      refMap.set(ref, (refMap.get(ref) || 0) + 1);

      const bucket = ensureDateBucket(v.istDateKey, v.istDate);
      bucket.visits += 1;
      bucket.visitorIds.add(v.visitorId);
    });

    snapshot.resumeEvents.forEach((r) => {
      const bucket = ensureDateBucket(r.istDateKey, r.istDate);
      if (r.actionType === 'resume_view') {
        bucket.views += 1;
      } else {
        bucket.downloads += 1;
      }
    });

    const dateSummaries = Array.from(dateMap.values())
      .map((b) => ({
        dateKey: b.dateKey,
        istDate: b.istDate,
        visits: b.visits,
        uniqueVisitors: b.visitorIds.size,
        downloads: b.downloads,
        views: b.views,
      }))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

    const topReferrers = Array.from(refMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    // Build last 7 IST days chart (derived cleanly from liveIST state)
    const todayNoonIST = new Date(`${todayKey}T12:00:00+05:30`).getTime();
    const dailySeries: { dateKey: string; label: string; visits: number; downloads: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayNoonIST - i * 86400000);
      const ist = formatIST(d);
      const dayVisits = snapshot.visits.filter((v) => v.istDateKey === ist.istDateKey).length;
      const dayDownloads = downloadsOnly.filter((r) => r.istDateKey === ist.istDateKey).length;
      dailySeries.push({
        dateKey: ist.istDateKey,
        label: ist.istDate.slice(0, 6),
        visits: dayVisits,
        downloads: dayDownloads,
      });
    }

    return {
      todayVisits,
      todayDownloads,
      pdfDownloads,
      printPreviews,
      resumeViews,
      conversionRate,
      deviceCounts,
      topReferrers,
      dailySeries,
      dateSummaries,
    };
  }, [snapshot, liveIST.istDateKey]);

  const filteredResumeEvents = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.resumeEvents.filter((r) => {
      if (selectedDateKey !== 'all' && r.istDateKey !== selectedDateKey) return false;
      if (resumeFilter === 'downloads' && r.actionType === 'resume_view') return false;
      if (resumeFilter === 'views' && r.actionType !== 'resume_view') return false;
      if (!q) return true;
      return (
        r.istDate.toLowerCase().includes(q) ||
        r.istTime.toLowerCase().includes(q) ||
        r.label.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q) ||
        r.device.toLowerCase().includes(q) ||
        r.browser.toLowerCase().includes(q) ||
        r.referrer.toLowerCase().includes(q) ||
        r.visitorId.toLowerCase().includes(q)
      );
    });
  }, [snapshot, resumeFilter, selectedDateKey, searchQuery]);

  const filteredVisits = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.visits.filter((v) => {
      if (selectedDateKey !== 'all' && v.istDateKey !== selectedDateKey) return false;
      if (!q) return true;
      return (
        v.istDate.toLowerCase().includes(q) ||
        v.istTime.toLowerCase().includes(q) ||
        v.location.toLowerCase().includes(q) ||
        v.device.toLowerCase().includes(q) ||
        v.browser.toLowerCase().includes(q) ||
        v.os.toLowerCase().includes(q) ||
        v.referrer.toLowerCase().includes(q) ||
        v.visitorId.toLowerCase().includes(q)
      );
    });
  }, [snapshot, selectedDateKey, searchQuery]);

  const configuredGA = getConfiguredGAMeasurementId();
  const maxChartVal = Math.max(1, ...metrics.dailySeries.map((d) => Math.max(d.visits, d.downloads)));

  // =========================================================================
  // 1. PRIVATE OWNER LOGIN SCREEN (Zero public exposure of analytics/secrets)
  // =========================================================================
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#030712] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
        {/* Ambient backdrop glows */}
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-violet-600/15 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-md relative z-10">
          <button
            type="button"
            onClick={onBackToPortfolio}
            className="mb-5 inline-flex items-center gap-2 text-xs font-mono text-slate-400 hover:text-cyan-300 transition-colors"
          >
            <ArrowLeft size={14} />
            <span>BACK TO PORTFOLIO</span>
          </button>

          <div className="rounded-3xl bg-slate-900/80 border border-white/10 backdrop-blur-2xl shadow-[0_25px_70px_rgba(0,0,0,0.65)] p-7 sm:p-8 space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-600/20 border border-cyan-400/40 flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.25)]">
                <Lock size={22} className="text-cyan-400" />
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 block">
                  PRIVATE ACCESS
                </span>
                <h1 className="font-heading font-black text-xl text-white tracking-tight">
                  OWNER LOGIN
                </h1>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Sign in with your administrator credentials to view private visitor metrics, India Standard Time (IST) logs, resume downloads, and Google Analytics insights.
            </p>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300 block">
                  Username or Email
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className="w-full px-4 py-3 rounded-xl bg-slate-950/90 border border-white/10 focus:border-cyan-400/70 focus:outline-none text-sm text-white placeholder-slate-500 transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-slate-300 block">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-4 py-3 pr-11 rounded-xl bg-slate-950/90 border border-white/10 focus:border-cyan-400/70 focus:outline-none text-sm text-white placeholder-slate-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-cyan-500 focus:ring-cyan-500"
                />
                <span>Keep me signed in on this browser</span>
              </label>

              {authError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-300 flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0 text-red-400" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-3 rounded-xl font-heading font-bold text-sm tracking-wider text-white bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 shadow-[0_0_25px_rgba(6,182,212,0.35)] transition-all disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <ShieldCheck size={16} />
                <span>{isLoggingIn ? 'VERIFYING...' : 'ACCESS ANALYTICS'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. AUTHENTICATED GOOGLE ANALYTICS & RESUME TELEMETRY DASHBOARD (IST)
  // =========================================================================
  return (
    <div className="min-h-screen bg-[#030712] text-slate-100 pb-16">
      {/* Top Sticky Admin Header */}
      <header className="sticky top-0 z-30 bg-[#030712]/90 backdrop-blur-2xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToPortfolio}
              className="p-2 rounded-xl bg-slate-900 border border-white/10 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 transition-all"
              title="Return to Portfolio"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-heading font-black text-lg sm:text-xl text-white tracking-tight">
                  PORTFOLIO ANALYTICS &amp; RESUME INSIGHTS
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-950/60 text-emerald-300 border border-emerald-500/30">
                  PRIVATE OWNER VIEW
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400 mt-0.5">
                <span className="inline-flex items-center gap-1.5 text-cyan-300 font-semibold">
                  <Clock size={12} />
                  {liveIST.full}
                </span>
                <span>•</span>
                <span>
                  Storage:{' '}
                  <strong className="text-slate-200">
                    {snapshot?.storageMode === 'redis'
                      ? 'Upstash Cloud Redis'
                      : snapshot?.storageMode === 'memory'
                        ? 'Serverless Session + Local'
                        : 'Local Browser Telemetry'}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  GA4:{' '}
                  <strong className={configuredGA ? 'text-emerald-400' : 'text-amber-300'}>
                    {configuredGA || 'Not Set'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={isLoadingData}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400/50 text-xs font-mono text-slate-200 inline-flex items-center gap-1.5 transition-all"
            >
              <RefreshCw size={13} className={isLoadingData ? 'animate-spin text-cyan-400' : ''} />
              <span>REFRESH</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-white/10 hover:border-emerald-400/50 text-xs font-mono text-emerald-300 inline-flex items-center gap-1.5 transition-all"
            >
              <Download size={13} />
              <span>EXPORT CSV</span>
            </button>

            {confirmClear ? (
              <div className="inline-flex items-center gap-1.5 bg-red-950/60 border border-red-500/40 rounded-xl px-2.5 py-1.5">
                <span className="text-[11px] font-mono text-red-200">Clear all?</span>
                <button
                  type="button"
                  onClick={() => void handleClearLogs()}
                  className="text-[11px] font-mono font-bold text-red-400 hover:text-white px-1.5"
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[11px] font-mono text-slate-300 hover:text-white px-1.5"
                >
                  NO
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-white/10 hover:border-red-400/50 text-xs font-mono text-slate-300 hover:text-red-300 inline-flex items-center gap-1.5 transition-all"
              >
                <Trash2 size={13} />
                <span>CLEAR</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-2 rounded-xl bg-red-950/40 border border-red-500/30 hover:bg-red-900/50 text-xs font-mono text-red-300 inline-flex items-center gap-1.5 transition-all"
            >
              <LogOut size={13} />
              <span>LOGOUT</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {dataError && (
          <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/40 text-xs text-red-300">
            {dataError}
          </div>
        )}

        {snapshot && snapshot.storageMode !== 'redis' && (
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-950/35 border border-amber-500/40 text-xs text-amber-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono font-bold text-amber-300">
                <AlertTriangle size={15} className="shrink-0" />
                <span>TEMPORARY SERVER MEMORY ACTIVE — CONNECT UPSTASH REDIS FOR PERMANENT LOGS</span>
              </div>
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-black/40 border border-amber-500/30 text-amber-200">
                Redis Env Keys: {snapshot.detectedRedisKeys?.length ? snapshot.detectedRedisKeys.join(', ') : 'None Connected'}
              </span>
            </div>
            <p className="text-amber-200/90 leading-relaxed">
              Right now, visits from other people&apos;s devices are held in temporary Vercel serverless memory and reset whenever Vercel restarts an idle container (~15–30 min). To save <strong>every visit &amp; resume download permanently forever</strong>: open <strong>Vercel → Storage → Create Database → Upstash for Redis (Free $0) → Connect Project</strong>, then <strong>Redeploy</strong> once.
            </p>
          </div>
        )}

        {/* 4 Summary KPI Cards (Clickable to Jump Directly to Detailed Logs) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => jumpToDetails('visitors', { dateKey: 'all' })}
            className={`text-left p-5 rounded-2xl bg-slate-900/70 border transition-all group cursor-pointer hover:-translate-y-0.5 ${
              activeTab === 'visitors'
                ? 'border-cyan-400 shadow-[0_0_25px_rgba(6,182,212,0.2)]'
                : 'border-cyan-500/20 hover:border-cyan-400/60'
            } space-y-2`}
          >
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>TOTAL SITE VISITS</span>
              <Users size={16} className="text-cyan-400" />
            </div>
            <div className="font-heading font-black text-3xl text-white">
              {snapshot?.totalVisits ?? 0}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-cyan-300">
              <span>Today (IST): {metrics.todayVisits} visits</span>
              <ArrowRight size={12} className="opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => jumpToDetails('visitors', { dateKey: 'all' })}
            className={`text-left p-5 rounded-2xl bg-slate-900/70 border transition-all group cursor-pointer hover:-translate-y-0.5 ${
              activeTab === 'visitors'
                ? 'border-violet-400 shadow-[0_0_25px_rgba(139,92,246,0.2)]'
                : 'border-violet-500/20 hover:border-violet-400/60'
            } space-y-2`}
          >
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>UNIQUE VISITORS</span>
              <Globe size={16} className="text-violet-400" />
            </div>
            <div className="font-heading font-black text-3xl text-white">
              {snapshot?.uniqueVisitors ?? 0}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-violet-300">
              <span>Click to view visitor log</span>
              <ArrowRight size={12} className="opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => jumpToDetails('resumes', { resumeFilter: 'downloads', dateKey: 'all' })}
            className={`text-left p-5 rounded-2xl bg-slate-900/70 border transition-all group cursor-pointer hover:-translate-y-0.5 ${
              activeTab === 'resumes' && resumeFilter === 'downloads'
                ? 'border-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.2)]'
                : 'border-emerald-500/20 hover:border-emerald-400/60'
            } space-y-2`}
          >
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>RESUME DOWNLOADS</span>
              <FileDown size={16} className="text-emerald-400" />
            </div>
            <div className="font-heading font-black text-3xl text-white">
              {snapshot?.totalDownloads ?? 0}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-emerald-300">
              <span>Today: {metrics.todayDownloads} • PDF: {metrics.pdfDownloads} • Print: {metrics.printPreviews}</span>
              <ArrowRight size={12} className="opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => jumpToDetails('resumes', { resumeFilter: 'all', dateKey: 'all' })}
            className={`text-left p-5 rounded-2xl bg-slate-900/70 border transition-all group cursor-pointer hover:-translate-y-0.5 ${
              activeTab === 'resumes' && resumeFilter === 'all'
                ? 'border-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.2)]'
                : 'border-amber-500/20 hover:border-amber-400/60'
            } space-y-2`}
          >
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>RESUME CONVERSION</span>
              <TrendingUp size={16} className="text-amber-400" />
            </div>
            <div className="font-heading font-black text-3xl text-white">
              {metrics.conversionRate}%
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-amber-300">
              <span>{metrics.resumeViews} views • Click for all activity</span>
              <ArrowRight size={12} className="opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </div>
          </button>
        </section>

        {/* Sub-page Tabs */}
        <div
          ref={detailsSectionRef}
          className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4 scroll-mt-24"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all inline-flex items-center gap-2 ${
                activeTab === 'overview'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                  : 'bg-slate-900/60 text-slate-400 border border-white/5 hover:text-white'
              }`}
            >
              <BarChart3 size={14} />
              <span>GOOGLE ANALYTICS &amp; OVERVIEW</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('resumes');
                setResumeFilter('all');
              }}
              className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all inline-flex items-center gap-2 ${
                activeTab === 'resumes'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                  : 'bg-slate-900/60 text-slate-400 border border-white/5 hover:text-white'
              }`}
            >
              <FileDown size={14} />
              <span>
                RESUME DOWNLOADS ({snapshot?.totalDownloads ?? 0} DL • {metrics.resumeViews} VIEW)
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('visitors')}
              className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all inline-flex items-center gap-2 ${
                activeTab === 'visitors'
                  ? 'bg-violet-500/20 text-violet-300 border border-violet-400/50'
                  : 'bg-slate-900/60 text-slate-400 border border-white/5 hover:text-white'
              }`}
            >
              <Activity size={14} />
              <span>VISITOR LOG ({snapshot?.visits.length ?? 0})</span>
            </button>
          </div>

          {activeTab !== 'overview' && (
            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search IST date, device, location..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900/80 border border-white/10 text-xs text-white placeholder-slate-500 focus:border-cyan-400/60 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* ======================================================= */}
        {/* TAB 1: GOOGLE ANALYTICS & OVERVIEW                      */}
        {/* ======================================================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* 7-Day IST Activity Chart */}
              <div className="lg:col-span-7 p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading font-bold text-base text-white">
                      7-DAY TRAFFIC &amp; RESUME DOWNLOADS (IST)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Grouped strictly by India Standard Time calendar dates (Asia/Kolkata)
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] font-mono">
                    <span className="inline-flex items-center gap-1.5 text-cyan-300">
                      <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" /> Visits
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-300">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" /> Downloads
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-3 pt-4 h-52 items-end border-b border-white/10 pb-3">
                  {metrics.dailySeries.map((day) => {
                    const visitHeight = Math.max(6, Math.round((day.visits / maxChartVal) * 100));
                    const dlHeight = Math.max(4, Math.round((day.downloads / maxChartVal) * 100));
                    return (
                      <button
                        type="button"
                        key={day.dateKey}
                        onClick={() => jumpToDetails('visitors', { dateKey: day.dateKey })}
                        title={`Click to view ${day.label} details: ${day.visits} visits, ${day.downloads} downloads`}
                        className="flex flex-col items-center justify-end h-full gap-2 rounded-xl hover:bg-white/[0.04] p-1 transition-colors cursor-pointer"
                      >
                        <div className="flex items-end gap-1.5 h-36 w-full justify-center">
                          <div
                            className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-cyan-600 to-cyan-400 transition-all"
                            style={{ height: `${day.visits > 0 ? visitHeight : 4}%`, opacity: day.visits > 0 ? 1 : 0.2 }}
                          />
                          <div
                            className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all"
                            style={{ height: `${day.downloads > 0 ? dlHeight : 4}%`, opacity: day.downloads > 0 ? 1 : 0.2 }}
                          />
                        </div>
                        <div className="text-center">
                          <span className="text-[10px] font-mono text-slate-400 block">{day.label}</span>
                          <span className="text-[10px] font-mono text-slate-300 font-bold">
                            {day.visits}/{day.downloads}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Date-Wise Totals Summary (IST) */}
                {metrics.dateSummaries.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-mono text-slate-400 uppercase flex items-center gap-1.5">
                      <Calendar size={12} className="text-cyan-400" />
                      <span>DATE-WISE TOTALS (CLICK A DATE TO INSPECT)</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {metrics.dateSummaries.map((ds) => (
                        <button
                          key={ds.dateKey}
                          type="button"
                          onClick={() => jumpToDetails(ds.downloads > 0 ? 'resumes' : 'visitors', { dateKey: ds.dateKey })}
                          className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-white/10 hover:border-cyan-400/50 text-[11px] font-mono transition-all flex items-center gap-2 cursor-pointer"
                        >
                          <span className="text-white font-bold">{ds.istDate}</span>
                          <span className="text-cyan-300">{ds.visits} Visits</span>
                          <span className="text-slate-600">•</span>
                          <span className="text-emerald-300">{ds.downloads} DL</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Google Analytics 4 Configuration & Live Status */}
              <div className="lg:col-span-5 p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300">
                      <BarChart3 size={18} />
                    </div>
                    <div>
                      <h2 className="font-heading font-bold text-base text-white">
                        GOOGLE ANALYTICS 4 (GA4)
                      </h2>
                      <p className="text-[11px] font-mono text-slate-400">
                        {configuredGA ? `Connected: ${configuredGA}` : 'Measurement ID Required'}
                      </p>
                    </div>
                  </div>
                  <a
                    href="https://analytics.google.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-cyan-300 inline-flex items-center gap-1"
                  >
                    <span>GA4 Console</span>
                    <ExternalLink size={11} />
                  </a>
                </div>

                <form onSubmit={handleSaveGAId} className="space-y-2">
                  <label className="text-[11px] font-mono text-slate-300 block">
                    GA4 Measurement ID (for browser preview or set <code className="text-cyan-300">VITE_GA_MEASUREMENT_ID</code> in Vercel)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={gaIdInput}
                      onChange={(e) => setGaIdInput(e.target.value)}
                      placeholder="G-XXXXXXXXXX"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs font-mono text-white placeholder-slate-500 focus:border-cyan-400/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-mono font-bold text-cyan-300"
                    >
                      APPLY
                    </button>
                  </div>
                  {gaSavedNotice && (
                    <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 size={12} /> GA4 initialized in this browser. Add VITE_GA_MEASUREMENT_ID in Vercel for all global visitors.
                    </p>
                  )}
                </form>

                <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-white/5 space-y-2 text-[11px] text-slate-300">
                  <div className="font-mono text-cyan-300 font-bold">
                    TRACKED GA4 EVENTS + IST METADATA
                  </div>
                  <ul className="space-y-1 text-slate-400 list-disc list-inside">
                    <li><code className="text-slate-200">page_view</code> — Site visit, device, referrer &amp; IST timestamp</li>
                    <li><code className="text-slate-200">resume_download</code> — Direct PDF download &amp; print save events</li>
                    <li><code className="text-slate-200">resume_view</code> — Curriculum Vitae modal opens</li>
                    <li><code className="text-slate-200">project_view</code> — Project case study inspections</li>
                  </ul>
                  <p className="text-[11px] text-slate-400 pt-1 border-t border-white/5">
                    <strong className="text-slate-200">Note on 30-min GA4 window:</strong> Google Analytics <em>Realtime</em> only displays the last 30 minutes; older users move into <strong>GA4 → Reports → Acquisition / Engagement</strong> (processed within 12–24 hrs).
                  </p>
                </div>

                {snapshot?.storageMode !== 'redis' && (
                  <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200/90 leading-relaxed">
                    <strong>Tip for Permanent Multi-Device Sync:</strong> Connect free <strong>Upstash Redis</strong> (or Vercel KV) in Vercel Marketplace (`KV_REST_API_URL` &amp; `KV_REST_API_TOKEN`) so every global visitor and resume download persists forever across serverless cold starts.
                  </div>
                )}
              </div>
            </div>

            {/* Device & Referrer Breakdown + Recent GA4 Stream */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Devices */}
              <div className="p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-4">
                <h3 className="font-heading font-bold text-sm text-white uppercase tracking-wider">
                  DEVICE BREAKDOWN
                </h3>
                <div className="space-y-3 text-xs">
                  {(
                    [
                      { label: 'Desktop', count: metrics.deviceCounts.Desktop, icon: Monitor, color: 'bg-cyan-400' },
                      { label: 'Mobile', count: metrics.deviceCounts.Mobile, icon: Smartphone, color: 'bg-violet-400' },
                      { label: 'Tablet', count: metrics.deviceCounts.Tablet, icon: Tablet, color: 'bg-emerald-400' },
                    ] as const
                  ).map((item) => {
                    const total = Math.max(1, snapshot?.visits.length || 0);
                    const pct = Math.round((item.count / total) * 100);
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex items-center justify-between text-slate-300">
                          <span className="inline-flex items-center gap-2">
                            <Icon size={14} className="text-slate-400" />
                            {item.label}
                          </span>
                          <span className="font-mono font-bold">
                            {item.count} ({snapshot?.visits.length ? pct : 0}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${item.color}`}
                            style={{ width: `${snapshot?.visits.length ? pct : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Traffic Sources */}
              <div className="p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-4">
                <h3 className="font-heading font-bold text-sm text-white uppercase tracking-wider">
                  TRAFFIC SOURCES
                </h3>
                {metrics.topReferrers.length === 0 ? (
                  <p className="text-xs text-slate-500">No referrer data recorded yet.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {metrics.topReferrers.map(([source, count]) => (
                      <div
                        key={source}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-white/5"
                      >
                        <span className="text-slate-200 truncate">{source}</span>
                        <span className="font-mono font-bold text-cyan-300">{count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* GA4 Live Event Stream */}
              <div className="p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-4">
                <h3 className="font-heading font-bold text-sm text-white uppercase tracking-wider">
                  RECENT GA4 EVENT STREAM
                </h3>
                {!snapshot?.gaEvents.length ? (
                  <p className="text-xs text-slate-500">No GA4 events fired from this browser yet.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {snapshot.gaEvents.slice(0, 12).map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 text-[11px] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-cyan-300 block truncate">
                            {ev.name}
                          </span>
                          <span className="font-mono text-slate-400">
                            {ev.istDate} • {ev.istTime}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] shrink-0 ${
                            ev.sentToGoogle
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {ev.sentToGoogle ? 'GA4 SENT' : 'LOGGED'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Live Resume Downloads & Site Visitors Preview Right on Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Latest Resume Downloads & Views */}
              <div className="p-6 rounded-3xl bg-slate-900/60 border border-emerald-500/20 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-heading font-bold text-sm text-white uppercase tracking-wider">
                      RECENT RESUME DOWNLOADS (IST)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Exact India date &amp; time when someone downloaded or opened your resume
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToDetails('resumes', { resumeFilter: 'all', dateKey: 'all' })}
                    className="text-[11px] font-mono font-bold text-emerald-300 hover:text-white inline-flex items-center gap-1"
                  >
                    <span>ALL ({snapshot?.resumeEvents.length ?? 0})</span>
                    <ArrowRight size={12} />
                  </button>
                </div>

                {!snapshot?.resumeEvents.length ? (
                  <p className="text-xs text-slate-500 font-mono py-4">
                    No resume downloads or views recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {snapshot.resumeEvents.slice(0, 6).map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3 rounded-2xl bg-slate-950/70 border border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                                ev.actionType === 'pdf_download'
                                  ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                                  : ev.actionType === 'print_preview'
                                    ? 'bg-sky-950/70 text-sky-300 border border-sky-500/30'
                                    : 'bg-slate-800 text-slate-300 border border-white/10'
                              }`}
                            >
                              {ev.label}
                            </span>
                            <span className="text-slate-300 font-medium">{ev.location}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {ev.device} • {ev.browser} ({ev.os}) • {ev.referrer}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <span className="text-white font-semibold block">{ev.istDate}</span>
                          <span className="text-[11px] text-cyan-300">{ev.istTime}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Latest Site Visitors */}
              <div className="p-6 rounded-3xl bg-slate-900/60 border border-violet-500/20 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-heading font-bold text-sm text-white uppercase tracking-wider">
                      RECENT SITE VISITORS (IST)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Exact India date &amp; time, location, and device for recent visits
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToDetails('visitors', { dateKey: 'all' })}
                    className="text-[11px] font-mono font-bold text-violet-300 hover:text-white inline-flex items-center gap-1"
                  >
                    <span>ALL ({snapshot?.visits.length ?? 0})</span>
                    <ArrowRight size={12} />
                  </button>
                </div>

                {!snapshot?.visits.length ? (
                  <p className="text-xs text-slate-500 font-mono py-4">
                    No visitor records yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {snapshot.visits.slice(0, 6).map((v) => (
                      <div
                        key={v.id}
                        className="p-3 rounded-2xl bg-slate-950/70 border border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-violet-300 font-bold">
                              {v.visitorId}
                            </span>
                            <span className="text-slate-200 font-medium">{v.location}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {v.device} • {v.os} • {v.browser} • {v.referrer}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <span className="text-white font-semibold block">{v.istDate}</span>
                          <span className="text-[11px] text-cyan-300">{v.istTime}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 2: RESUME DOWNLOADS (INDIA TIME - IST)              */}
        {/* ======================================================= */}
        {activeTab === 'resumes' && (
          <div className="p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading font-bold text-base text-white">
                  RESUME DOWNLOADS &amp; VIEWS LOG (INDIA STANDARD TIME)
                </h2>
                <p className="text-xs text-slate-400">
                  Exact IST timestamp, download action, location, device, and traffic source for every resume interaction.
                </p>
              </div>
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-white/10">
                {(
                  [
                    { id: 'all', label: `All (${snapshot?.resumeEvents.length ?? 0})` },
                    { id: 'downloads', label: `Downloads (${metrics.pdfDownloads + metrics.printPreviews})` },
                    { id: 'views', label: `Views (${metrics.resumeViews})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setResumeFilter(tab.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-mono transition-all ${
                      resumeFilter === tab.id
                        ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Date-wise Resume Totals Filter Bar */}
            {metrics.dateSummaries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1.5 mr-1">
                  <Calendar size={12} className="text-emerald-400" />
                  DATE TOTALS:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey('all')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-mono transition-all ${
                    selectedDateKey === 'all'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 font-bold'
                      : 'bg-slate-950 text-slate-400 border border-white/10 hover:text-white'
                  }`}
                >
                  All Dates ({snapshot?.totalDownloads ?? 0} DL • {metrics.resumeViews} View)
                </button>
                {metrics.dateSummaries.map((ds) => (
                  <button
                    key={ds.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(ds.dateKey)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-mono transition-all ${
                      selectedDateKey === ds.dateKey
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-white/10 hover:border-emerald-400/40'
                    }`}
                  >
                    {ds.istDate}: {ds.downloads} DL • {ds.views} View
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-mono uppercase text-slate-400">
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">Date (IST)</th>
                    <th className="py-3 px-3">Time (IST)</th>
                    <th className="py-3 px-3">Action</th>
                    <th className="py-3 px-3">Location</th>
                    <th className="py-3 px-3">Device / Browser</th>
                    <th className="py-3 px-3">Referrer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredResumeEvents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 font-mono">
                        No resume download or view records match your filter yet.
                      </td>
                    </tr>
                  ) : (
                    filteredResumeEvents.map((ev, index) => (
                      <tr key={ev.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 px-3 font-mono text-slate-500">{index + 1}</td>
                        <td className="py-3 px-3 font-mono text-white font-semibold whitespace-nowrap">
                          {ev.istDate}
                        </td>
                        <td className="py-3 px-3 font-mono text-cyan-300 whitespace-nowrap">
                          {ev.istTime}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
                              ev.actionType === 'pdf_download'
                                ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                                : ev.actionType === 'print_preview'
                                  ? 'bg-sky-950/70 text-sky-300 border border-sky-500/30'
                                  : 'bg-slate-800 text-slate-300 border border-white/10'
                            }`}
                          >
                            {ev.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{ev.location}</td>
                        <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                          {ev.device} • {ev.browser} ({ev.os})
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-400">{ev.referrer}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 3: SITE VISITOR LOG (INDIA TIME - IST)              */}
        {/* ======================================================= */}
        {activeTab === 'visitors' && (
          <div className="p-6 rounded-3xl bg-slate-900/60 border border-white/10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading font-bold text-base text-white">
                  SITE VISITORS LOG (INDIA STANDARD TIME)
                </h2>
                <p className="text-xs text-slate-400">
                  Complete timeline of visitors with exact India date &amp; time, location, device profile, and referrer.
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-violet-950/50 border border-violet-500/30 text-xs font-mono text-violet-300 font-bold">
                Showing {filteredVisits.length} of {snapshot?.totalVisits ?? 0} total visits
              </div>
            </div>

            {/* Date-wise Visitor Totals Filter Bar */}
            {metrics.dateSummaries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1.5 mr-1">
                  <Calendar size={12} className="text-violet-400" />
                  DATE TOTALS:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey('all')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-mono transition-all ${
                    selectedDateKey === 'all'
                      ? 'bg-violet-500/20 text-violet-300 border border-violet-400/50 font-bold'
                      : 'bg-slate-950 text-slate-400 border border-white/10 hover:text-white'
                  }`}
                >
                  All Dates ({snapshot?.totalVisits ?? 0} Visits)
                </button>
                {metrics.dateSummaries.map((ds) => (
                  <button
                    key={ds.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(ds.dateKey)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-mono transition-all ${
                      selectedDateKey === ds.dateKey
                        ? 'bg-violet-500/20 text-violet-300 border border-violet-400/50 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-white/10 hover:border-violet-400/40'
                    }`}
                  >
                    {ds.istDate}: {ds.visits} Visits ({ds.uniqueVisitors} Unique)
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-mono uppercase text-slate-400">
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">Date (IST)</th>
                    <th className="py-3 px-3">Time (IST)</th>
                    <th className="py-3 px-3">Visitor ID</th>
                    <th className="py-3 px-3">Location</th>
                    <th className="py-3 px-3">Device / OS / Browser</th>
                    <th className="py-3 px-3">Screen</th>
                    <th className="py-3 px-3">Mode</th>
                    <th className="py-3 px-3">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredVisits.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500 font-mono">
                        No visitor records match your search yet.
                      </td>
                    </tr>
                  ) : (
                    filteredVisits.map((v, index) => (
                      <tr key={v.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 px-3 font-mono text-slate-500">{index + 1}</td>
                        <td className="py-3 px-3 font-mono text-white font-semibold whitespace-nowrap">
                          {v.istDate}
                        </td>
                        <td className="py-3 px-3 font-mono text-cyan-300 whitespace-nowrap">
                          {v.istTime}
                        </td>
                        <td className="py-3 px-3 font-mono text-violet-300 whitespace-nowrap">
                          {v.visitorId}
                        </td>
                        <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{v.location}</td>
                        <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                          {v.device} • {v.os} • {v.browser}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap">
                          {v.screen}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-300 uppercase">
                          {v.mode}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-400">{v.referrer}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
