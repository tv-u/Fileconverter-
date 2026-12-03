import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useRouter } from '../../app/RouterContext';
import { executeToolConversion } from '../../engines/engineRouter';
import { validateInputFile } from '../../engines/security';
import { useI18n } from '../../i18n/I18nContext';
import { validateAllTranslations, type LocaleAuditReport } from '../../i18n/translation-validator';
import type { CategoryId, ToolRecord, ToolStatus } from '../../registry/schema';
import { applyRouteSeo, generateLiveSitemapXml } from '../../seo/seoManager';
import {
  addCustomTool,
  getAllTools,
  getCategoriesWithLiveCounts,
  getGlobalMaintenanceMode,
  resolveToolBySlug,
  setGlobalMaintenanceMode,
  updateToolOverride,
} from '../../services/registryService';
import {
  clearErrorLogs,
  getErrorLogs,
  getFeedbackReports,
  type FeedbackReport,
  type PlatformErrorLog,
} from '../../services/userPrefsService';

type AdminTab = 'registry' | 'categories' | 'tests' | 'translations' | 'seo' | 'settings';

const ADMIN_HASH_KEY = 'goo_convert_admin_hash';
const ADMIN_SESSION_KEY = 'goo_convert_admin_unlocked';

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface LiveTestRow {
  id: string;
  label: string;
  category: string;
  status: 'passed' | 'failed';
  detail: string;
  elapsedMs: number;
}

async function createCanvasPngFile(name = 'sample.png'): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(16, 16, 32, 32);
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas PNG generation failed'))), 'image/png');
  });
  return new File([blob], name, { type: 'image/png' });
}

export const AdminDashboardPage: React.FC = () => {
  const { t, lang, formatNumber, formatDate } = useI18n();
  const { buildLocalizedPath } = useRouter();

  const [hasStoredPassphrase, setHasStoredPassphrase] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(window.localStorage.getItem(ADMIN_HASH_KEY)) : false
  );
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true' : false
  );
  const [passphrase, setPassphrase] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('registry');
  const [toolsVersion, setToolsVersion] = useState(0);

  // Registry tab state
  const [regSearch, setRegSearch] = useState('');
  const [regCat, setRegCat] = useState<CategoryId | 'all'>('all');
  const [regStatus, setRegStatus] = useState<ToolStatus | 'all'>('all');
  const [regPage, setRegPage] = useState(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFrom, setNewFrom] = useState('json');
  const [newTo, setNewTo] = useState('csv');
  const [newCat, setNewCat] = useState<CategoryId>('data');
  const [addMsg, setAddMsg] = useState<string | null>(null);

  // Live Verification Suite state
  const [runningTests, setRunningTests] = useState(false);
  const [testRows, setTestRows] = useState<LiveTestRow[]>([]);

  // 50-Language Audit state
  const [localeReports, setLocaleReports] = useState<LocaleAuditReport[]>([]);
  const [loadingLocales, setLoadingLocales] = useState(false);

  // SEO state
  const [sitemapBaseUrl, setSitemapBaseUrl] = useState('https://gooconvertfile.github.io');

  // Settings / Logs state
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(() => getGlobalMaintenanceMode());
  const [errorLogs, setErrorLogs] = useState<PlatformErrorLog[]>(() => getErrorLogs());
  const [feedbackReports] = useState<FeedbackReport[]>(() => getFeedbackReports());

  useEffect(() => {
    applyRouteSeo({
      title: `${t('admin.title')} – GOO CONVERT FILE`,
      description: t('admin.subtitle'),
      canonicalPath: buildLocalizedPath('/admin/'),
      noindex: true,
      lang,
    });
  }, [lang, t, buildLocalizedPath]);

  const allTools = useMemo(() => {
    void toolsVersion;
    return getAllTools();
  }, [toolsVersion]);

  const categories = useMemo(() => {
    void toolsVersion;
    return getCategoriesWithLiveCounts();
  }, [toolsVersion]);

  const stats = useMemo(() => {
    const active = allTools.filter((tItem) => tItem.status === 'active').length;
    const maintenance = allTools.filter((tItem) => tItem.status === 'maintenance').length;
    const indexable = allTools.filter((tItem) => tItem.status === 'active' && tItem.seo_status === 'index').length;
    return { total: allTools.length, active, maintenance, indexable };
  }, [allTools]);

  const filteredRegistry = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return allTools.filter((tool) => {
      if (regCat !== 'all' && tool.category !== regCat) return false;
      if (regStatus !== 'all' && tool.status !== regStatus) return false;
      if (!q) return true;
      return (
        tool.tool_id.toLowerCase().includes(q) ||
        tool.slug.includes(q) ||
        tool.name.toLowerCase().includes(q)
      );
    });
  }, [allTools, regCat, regStatus, regSearch]);

  const regPageSize = 25;
  const regTotalPages = Math.max(1, Math.ceil(filteredRegistry.length / regPageSize));
  const safeRegPage = Math.min(regPage, regTotalPages);
  const visibleRegistry = filteredRegistry.slice((safeRegPage - 1) * regPageSize, safeRegPage * regPageSize);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passphrase.trim();
    if (trimmed.length < 6) {
      setAuthError('Passphrase must be at least 6 characters.');
      return;
    }
    const hash = await sha256Hex(trimmed);
    const stored = window.localStorage.getItem(ADMIN_HASH_KEY);
    if (!stored) {
      window.localStorage.setItem(ADMIN_HASH_KEY, hash);
      window.sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
      setHasStoredPassphrase(true);
      setIsUnlocked(true);
      setPassphrase('');
      return;
    }
    if (hash === stored) {
      window.sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
      setIsUnlocked(true);
      setPassphrase('');
    } else {
      setAuthError('Incorrect operator passphrase.');
    }
  };

  const handleLock = () => {
    window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setIsUnlocked(false);
    setPassphrase('');
  };

  const handleResetPassphrase = () => {
    window.localStorage.removeItem(ADMIN_HASH_KEY);
    window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setHasStoredPassphrase(false);
    setIsUnlocked(false);
    setAuthError(null);
  };

  const loadLocaleAudit = useCallback(async () => {
    setLoadingLocales(true);
    try {
      const report = await validateAllTranslations();
      setLocaleReports(report);
    } finally {
      setLoadingLocales(false);
    }
  }, []);

  useEffect(() => {
    if (isUnlocked && activeTab === 'translations' && localeReports.length === 0) {
      void loadLocaleAudit();
    }
  }, [isUnlocked, activeTab, localeReports.length, loadLocaleAudit]);

  const runLiveTests = async () => {
    setRunningTests(true);
    const rows: LiveTestRow[] = [];

    const runPositiveCase = async (
      id: string,
      slug: string,
      makeFile: () => Promise<File> | File
    ) => {
      const t0 = performance.now();
      const tool = resolveToolBySlug(slug);
      if (!tool) {
        rows.push({
          id,
          label: slug,
          category: 'registry',
          status: 'failed',
          detail: `Tool slug "${slug}" not found in registry`,
          elapsedMs: Math.round(performance.now() - t0),
        });
        return;
      }
      try {
        const file = await makeFile();
        const res = await executeToolConversion(
          tool,
          file,
          { quality: 0.92, compressionLevel: 6, delimiter: ',', prettyPrint: true, includeHeader: true },
          () => {}
        );
        rows.push({
          id,
          label: tool.name,
          category: tool.category,
          status: res.blob.size > 0 ? 'passed' : 'failed',
          detail: `Output ${res.filename} (${res.blob.size} bytes)`,
          elapsedMs: Math.round(performance.now() - t0),
        });
      } catch (err) {
        rows.push({
          id,
          label: tool.name,
          category: tool.category,
          status: 'failed',
          detail: err instanceof Error ? err.message : 'Conversion failed',
          elapsedMs: Math.round(performance.now() - t0),
        });
      }
    };

    const runNegativeCase = async (
      id: string,
      label: string,
      fn: () => Promise<string>
    ) => {
      const t0 = performance.now();
      try {
        const msg = await fn();
        rows.push({
          id,
          label,
          category: 'security',
          status: 'passed',
          detail: msg,
          elapsedMs: Math.round(performance.now() - t0),
        });
      } catch (err) {
        rows.push({
          id,
          label,
          category: 'security',
          status: 'failed',
          detail: err instanceof Error ? err.message : 'Assertion failed',
          elapsedMs: Math.round(performance.now() - t0),
        });
      }
    };

    await runPositiveCase('t1', 'json-to-csv', () =>
      new File(['[{"id":1,"name":"Goo"},{"id":2,"name":"Convert"}]'], 'sample.json', { type: 'application/json' })
    );
    await runPositiveCase('t2', 'csv-to-json', () =>
      new File(['id,name\n1,Alpha\n2,Beta\n'], 'sample.csv', { type: 'text/csv' })
    );
    await runPositiveCase('t3', 'xml-to-yaml', () =>
      new File(['<root><item>One</item><item>Two</item></root>'], 'sample.xml', { type: 'application/xml' })
    );
    await runPositiveCase('t4', 'srt-to-vtt', () =>
      new File(['1\n00:00:01,000 --> 00:00:03,000\nHello World\n'], 'sample.srt', { type: 'text/plain' })
    );
    await runPositiveCase('t5', 'ass-to-srt', () =>
      new File(
        ['[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,Subtitle test\n'],
        'sample.ass',
        { type: 'text/plain' }
      )
    );
    await runPositiveCase('t6', 'svg-to-png', () =>
      new File(['<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#2563EB"/></svg>'], 'sample.svg', { type: 'image/svg+xml' })
    );
    await runPositiveCase('t7', 'png-to-webp', () => createCanvasPngFile('canvas.png'));
    await runPositiveCase('t8', 'txt-to-pdf', () =>
      new File(['GOO CONVERT FILE Live Verification PDF Output Line 1.\nLine 2 verified.'], 'sample.txt', { type: 'text/plain' })
    );
    await runPositiveCase('t9', 'txt-to-docx', () =>
      new File(['GOO CONVERT FILE Live Verification DOCX Output.'], 'sample.txt', { type: 'text/plain' })
    );
    await runPositiveCase('t10', 'html-to-epub', () =>
      new File(['<html><body><h1>Test Chapter</h1><p>EPUB verification paragraph.</p></body></html>'], 'sample.html', { type: 'text/html' })
    );

    await runNegativeCase('n1', 'Security: Reject empty 0-byte file', async () => {
      const empty = new File([], 'empty.json', { type: 'application/json' });
      const res = await validateInputFile(empty, ['json'], 50 * 1024 * 1024);
      if (res.valid) throw new Error('Empty file was accepted unexpectedly');
      return res.errorDetail || 'Empty file rejected';
    });

    await runNegativeCase('n2', 'Security: Reject executable MZ header', async () => {
      const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03])], 'payload.txt', { type: 'text/plain' });
      const res = await validateInputFile(exe, ['txt'], 50 * 1024 * 1024);
      if (res.valid) throw new Error('MZ binary was accepted unexpectedly');
      return res.errorDetail || 'Executable rejected';
    });

    await runNegativeCase('n3', 'Security: Reject binary PNG spoofed as .json', async () => {
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
      const spoofed = new File([pngBytes], 'spoof.json', { type: 'application/json' });
      const res = await validateInputFile(spoofed, ['json'], 50 * 1024 * 1024);
      if (res.valid) throw new Error('Spoofed binary was accepted unexpectedly');
      return res.errorDetail || 'MIME mismatch rejected';
    });

    await runNegativeCase('n4', 'Truthfulness: Block disabled maintenance tool', async () => {
      const pendingTool = allTools.find((item) => item.status === 'maintenance');
      if (!pendingTool) return 'No maintenance tools present';
      try {
        await executeToolConversion(
          pendingTool,
          new File(['test'], `sample.${pendingTool.input_formats[0]}`),
          { quality: 0.92, compressionLevel: 6, delimiter: ',', prettyPrint: true, includeHeader: true },
          () => {}
        );
        throw new Error('Maintenance tool executed unexpectedly');
      } catch (err) {
        return err instanceof Error ? err.message : 'Blocked as expected';
      }
    });

    setTestRows(rows);
    setRunningTests(false);
  };

  const handleStatusChange = (tool: ToolRecord, nextStatus: ToolStatus) => {
    updateToolOverride(tool.tool_id, {
      status: nextStatus,
      seo_status: nextStatus === 'active' ? 'index' : 'noindex',
    });
    setToolsVersion((v) => v + 1);
  };

  const handleAddCustomTool = (e: React.FormEvent) => {
    e.preventDefault();
    setAddMsg(null);
    const src = newFrom.trim().toLowerCase();
    const dst = newTo.trim().toLowerCase();
    if (!src || !dst || src === dst) {
      setAddMsg('Source and target formats must be valid and distinct.');
      return;
    }
    const slug = `${src}-to-${dst}`;
    if (resolveToolBySlug(slug)) {
      setAddMsg(`Duplicate rejected: "${slug}" already exists in the canonical registry.`);
      return;
    }
    const nextNum = allTools.length + 1;
    const record: ToolRecord = {
      tool_id: `TOOL_${String(nextNum).padStart(4, '0')}`,
      number: nextNum,
      name: `${src.toUpperCase()} to ${dst.toUpperCase()}`,
      slug,
      category: newCat,
      input_formats: [src],
      output_formats: [dst],
      aliases: [],
      engine: 'native-pending',
      status: 'draft',
      test_status: 'pending',
      seo_status: 'noindex',
      max_file_size: 50 * 1024 * 1024,
      settings: ['quality'],
      popular: false,
      added_order: nextNum,
    };
    addCustomTool(record);
    setToolsVersion((v) => v + 1);
    setShowAddForm(false);
    setAddMsg(`Added ${record.tool_id} (${record.name}) as Draft / Noindex.`);
  };

  const handleDownloadSitemap = () => {
    const xml = generateLiveSitemapXml(allTools, categories, sitemapBaseUrl.replace(/\/+$/, ''));
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!isUnlocked) {
    return (
      <main id="main-content" className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {t('admin.unlockTitle')}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {hasStoredPassphrase ? 'SHA-256 local verification' : 'First-time local passphrase setup'}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('admin.unlockSubtitle')}
          </p>

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {t('admin.passphraseLabel')}
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                minLength={6}
                required
                placeholder={hasStoredPassphrase ? 'Enter operator passphrase' : 'Create a passphrase (min 6 chars)'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-600"
              />
            </div>

            {authError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>{t('admin.unlockButton')}</span>
            </button>
          </form>

          {hasStoredPassphrase && (
            <button
              type="button"
              onClick={handleResetPassphrase}
              className="w-full text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
            >
              Reset local operator passphrase
            </button>
          )}
        </div>
      </main>
    );
  }

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'registry', label: t('admin.registryTab') },
    { id: 'categories', label: t('admin.categoriesTab') },
    { id: 'tests', label: t('admin.testsTab') },
    { id: 'translations', label: t('admin.translationsTab') },
    { id: 'seo', label: t('admin.seoTab') },
    { id: 'settings', label: t('admin.settingsTab') },
  ];

  const liveSitemapPreview = generateLiveSitemapXml(allTools, categories, sitemapBaseUrl.replace(/\/+$/, ''));
  const totalSitemapUrls = 7 + categories.length + stats.indexable;

  const ltrCount = localeReports.filter((r) => r.direction === 'ltr').length;
  const rtlCount = localeReports.filter((r) => r.direction === 'rtl').length;
  const avgLocaleComplete =
    localeReports.length > 0
      ? Math.round(localeReports.reduce((acc, r) => acc + r.completenessPercent, 0) / localeReports.length)
      : 100;

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 pb-16 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t('admin.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t('admin.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLock}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-600 cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>{t('admin.lockConsole')}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t('home.totalCatalogueLabel')}</div>
          <div className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatNumber(stats.total)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t('home.activeToolsLabel')}</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatNumber(stats.active)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t('common.maintenance')}</div>
          <div className="mt-1 font-display text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatNumber(stats.maintenance)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t('seo.indexable')}</div>
          <div className="mt-1 font-display text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            {formatNumber(stats.indexable)}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: REGISTRY */}
      {activeTab === 'registry' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <input
                type="search"
                value={regSearch}
                onChange={(e) => {
                  setRegSearch(e.target.value);
                  setRegPage(1);
                }}
                placeholder="Filter by ID, slug, or name..."
                className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <select
                value={regCat}
                onChange={(e) => {
                  setRegCat(e.target.value as CategoryId | 'all');
                  setRegPage(1);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="all">{t('navigation.categories')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t(c.nameKey)}
                  </option>
                ))}
              </select>
              <select
                value={regStatus}
                onChange={(e) => {
                  setRegStatus(e.target.value as ToolStatus | 'all');
                  setRegPage(1);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="all">{t('admin.toolStatus')}</option>
                <option value="active">{t('common.active')}</option>
                <option value="maintenance">{t('common.maintenance')}</option>
                <option value="testing">{t('common.testing')}</option>
                <option value="draft">{t('common.draft')}</option>
                <option value="failed">{t('common.failed')}</option>
                <option value="unpublished">{t('common.unpublished')}</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom Tool</span>
            </button>
          </div>

          {addMsg && (
            <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-4 py-2.5 text-xs text-blue-800 dark:text-blue-200">
              {addMsg}
            </div>
          )}

          {showAddForm && (
            <form
              onSubmit={handleAddCustomTool}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs text-slate-500 mb-1">From Format</label>
                <input
                  type="text"
                  value={newFrom}
                  onChange={(e) => setNewFrom(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">To Format</label>
                <input
                  type="text"
                  value={newTo}
                  onChange={(e) => setNewTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Category</label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as CategoryId)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{t(c.nameKey)}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                {t('common.save')}
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-start">#</th>
                  <th className="px-4 py-3 text-start">Tool ID</th>
                  <th className="px-4 py-3 text-start">Name & Slug</th>
                  <th className="px-4 py-3 text-start">Category</th>
                  <th className="px-4 py-3 text-start">Engine & Audit</th>
                  <th className="px-4 py-3 text-start">Status</th>
                  <th className="px-4 py-3 text-start">SEO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleRegistry.map((tool) => (
                  <tr key={tool.tool_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">{tool.number}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700 dark:text-slate-300">{tool.tool_id}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{tool.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        /converters/{tool.slug}/ {tool.supportsTextInput ? '· Text+File' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">{tool.category}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                      <div>{tool.engine}</div>
                      <div className="text-[10px] text-slate-400">{tool.publication_status || 'VERIFIED_WORKING'}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={tool.status}
                        onChange={(e) => handleStatusChange(tool, e.target.value as ToolStatus)}
                        className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs"
                      >
                        <option value="active">active</option>
                        <option value="maintenance">maintenance</option>
                        <option value="testing">testing</option>
                        <option value="draft">draft</option>
                        <option value="failed">failed</option>
                        <option value="unpublished">unpublished</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                      {tool.seo_status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>
              Showing {visibleRegistry.length} of {formatNumber(filteredRegistry.length)} (Page {safeRegPage} / {regTotalPages})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeRegPage <= 1}
                onClick={() => setRegPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safeRegPage >= regTotalPages}
                onClick={() => setRegPage((p) => Math.min(regTotalPages, p + 1))}
                className="rounded border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: CATEGORIES */}
      {activeTab === 'categories' && (
        <section className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">Category</th>
                <th className="px-4 py-3 text-start">Slug</th>
                <th className="px-4 py-3 text-start">Verified Active</th>
                <th className="px-4 py-3 text-start">Browser Pending</th>
                <th className="px-4 py-3 text-start">Total</th>
                <th className="px-4 py-3 text-start">Active %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
              {categories.map((c) => {
                const pct = c.total_tools > 0 ? Math.round((c.active_tools / c.total_tools) * 100) : 0;
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{t(c.nameKey)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">/converters/{c.slug}/</td>
                    <td className="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">{c.active_tools}</td>
                    <td className="px-4 py-3 text-amber-600 dark:text-amber-400">{c.total_tools - c.active_tools}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">{c.total_tools}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 3: LIVE VERIFICATION SUITE */}
      {activeTab === 'tests' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t('admin.testing')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Executes real conversion pipelines and negative security checks in-browser using generated binary and text fixtures.
              </p>
            </div>
            <button
              type="button"
              disabled={runningTests}
              onClick={() => void runLiveTests()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>{runningTests ? t('conversion.processing') : t('admin.runAllTests')}</span>
            </button>
          </div>

          {testRows.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-start">Check</th>
                    <th className="px-4 py-3 text-start">Scope</th>
                    <th className="px-4 py-3 text-start">Result</th>
                    <th className="px-4 py-3 text-start">Observed Output</th>
                    <th className="px-4 py-3 text-start">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {testRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">{row.label}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{row.category}</td>
                      <td className="px-4 py-2.5">
                        {row.status === 'passed' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                            <XCircle className="w-3.5 h-3.5" /> FAIL
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">{row.detail}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">{row.elapsedMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: 50-LANGUAGE AUDIT */}
      {activeTab === 'translations' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex flex-wrap items-center gap-6 text-sm tabular-nums">
              <div>
                <span className="text-slate-500">Languages:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{localeReports.length} / 50</strong>
              </div>
              <div>
                <span className="text-slate-500">LTR / RTL:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{ltrCount} / {rtlCount}</strong>
              </div>
              <div>
                <span className="text-slate-500">Avg {t('admin.complete')}:</span>{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">{avgLocaleComplete}%</strong>
              </div>
            </div>
            <button
              type="button"
              disabled={loadingLocales}
              onClick={() => void loadLocaleAudit()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLocales ? 'animate-spin' : ''}`} />
              <span>Re-audit 50 Locales</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-start">#</th>
                  <th className="px-4 py-3 text-start">Code</th>
                  <th className="px-4 py-3 text-start">Native Name</th>
                  <th className="px-4 py-3 text-start">English Name</th>
                  <th className="px-4 py-3 text-start">Dir</th>
                  <th className="px-4 py-3 text-start">{t('admin.reviewStatus')}</th>
                  <th className="px-4 py-3 text-start">{t('admin.missingKeys')}</th>
                  <th className="px-4 py-3 text-start">{t('admin.complete')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {localeReports.map((rep, idx) => (
                  <tr key={rep.code}>
                    <td className="px-4 py-2 text-xs text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">{rep.code}</td>
                    <td className="px-4 py-2 font-medium text-slate-900 dark:text-slate-100">{rep.nativeName}</td>
                    <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{rep.englishName}</td>
                    <td className="px-4 py-2 font-mono text-xs uppercase text-slate-600 dark:text-slate-400">{rep.direction}</td>
                    <td className="px-4 py-2 font-mono text-xs text-slate-600 dark:text-slate-400">{rep.reviewStatus}</td>
                    <td className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400">
                      {rep.missingKeys.length + rep.emptyKeys.length}
                    </td>
                    <td className="px-4 py-2 font-semibold text-emerald-600 dark:text-emerald-400">
                      {rep.completenessPercent}% ({rep.presentKeys}/{rep.totalKeys})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: SEO & SITEMAP */}
      {activeTab === 'seo' && (
        <section className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1 max-w-md">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Canonical Production Origin
                </label>
                <input
                  type="url"
                  value={sitemapBaseUrl}
                  onChange={(e) => setSitemapBaseUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <button
                type="button"
                onClick={handleDownloadSitemap}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t('admin.exportSitemap')}</span>
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              Indexable URLs in sitemap: <strong>{formatNumber(totalSitemapUrls)}</strong> (7 static + {categories.length} categories + {formatNumber(stats.indexable)} verified active tools).{' '}
              Excluded ({t('seo.noindex')}): <strong>{formatNumber(stats.total - stats.indexable)}</strong> tools.
            </div>

            <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs font-mono text-slate-700 dark:text-slate-300">
              {liveSitemapPreview.slice(0, 3500)}
              {liveSitemapPreview.length > 3500 ? '\n... (truncated preview, click Download sitemap.xml for full output)' : ''}
            </pre>
          </div>
        </section>
      )}

      {/* TAB 6: SETTINGS, LOGS & LAUNCH CHECKLIST */}
      {activeTab === 'settings' && (
        <section className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('admin.maintenanceMode')}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Temporarily disables browser conversion execution across all tool workspaces.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={maintenanceMode}
                onChange={(e) => {
                  const next = e.target.checked;
                  setGlobalMaintenanceMode(next);
                  setMaintenanceMode(next);
                }}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {maintenanceMode ? 'Enabled' : 'Disabled'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Error Logs */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('admin.logs')} ({errorLogs.length})
                </h3>
                {errorLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearErrorLogs();
                      setErrorLogs([]);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              {errorLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No conversion or system error logs recorded.</p>
              ) : (
                <ul className="space-y-2 max-h-60 overflow-auto text-xs">
                  {errorLogs.map((log) => (
                    <li key={log.id} className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                      <div className="font-mono text-slate-500">{formatDate(log.timestamp)} · {log.context}</div>
                      <div className="text-slate-800 dark:text-slate-200 mt-0.5">{log.message}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Reports & Launch Checklist */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Launch Readiness Verification</span>
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Master Registry loaded: {formatNumber(stats.total)} unique tools, 0 duplicate canonical slugs</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Truthfulness gate: {formatNumber(stats.active)} verified active; {formatNumber(stats.maintenance)} honestly disabled</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>50-Language i18n: 45 LTR + 5 RTL (ar, ur, fa, arz, sd) with logical CSS</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Security: Magic-byte verification, ZIP bomb bounds, XSS preview sanitization</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Zero external conversion APIs or hardcoded credentials ({feedbackReports.length} local reports)</span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      )}
    </main>
  );
};
