import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  FileCode2,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  Link2,
  Plus,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { useRouter } from '../../app/RouterContext';
import { GlobalSearchBar } from '../../components/GlobalSearchBar';
import { MonetagSponsoredCard } from '../../components/MonetagSponsoredCard';
import { ToolCard } from '../../components/ToolCard';
import { detectMagicFormat } from '../../engines/security';
import { useI18n } from '../../i18n/I18nContext';
import type { ToolRecord } from '../../registry/schema';
import { applyRouteSeo } from '../../seo/seoManager';
import { setPendingHandoffFiles } from '../../services/pendingFileService';
import {
  getCategoriesWithLiveCounts,
  getCategoryPermalink,
  getPublicationAuditSummary,
  getPublishedTools,
  getToolPermalink,
  resolveToolBySlug,
  suggestToolsForFormat,
} from '../../services/registryService';
import {
  getFavorites,
  getRecentToolIds,
  getUsageCounts,
  toggleFavorite,
} from '../../services/userPrefsService';

const FLAGSHIP_PILLS = [
  { id: 'all', label: 'All Verified', labelHi: 'सभी सत्यापित', slug: '', btn: 'btn-pink-yellow' },
  { id: 'txt-to-pdf', label: 'TXT to PDF', labelHi: 'TXT → PDF', slug: 'txt-to-pdf', btn: 'btn-pink' },
  { id: 'pdf-to-docx', label: 'PDF to DOCX', labelHi: 'PDF → DOCX', slug: 'pdf-to-docx', btn: 'btn-neon' },
  { id: 'json-to-csv', label: 'JSON to CSV', labelHi: 'JSON → CSV', slug: 'json-to-csv', btn: 'btn-cyan' },
  { id: 'jpg-to-png', label: 'JPG to PNG', labelHi: 'JPG → PNG', slug: 'jpg-to-png', btn: 'btn-lime' },
  { id: 'srt-to-vtt', label: 'SRT to VTT', labelHi: 'SRT → VTT', slug: 'srt-to-vtt', btn: 'btn-violet' },
  { id: 'zip-to-tar', label: 'ZIP to TAR', labelHi: 'ZIP → TAR', slug: 'zip-to-tar', btn: 'btn-coral' },
  { id: 'wav-to-aiff', label: 'WAV to AIFF', labelHi: 'WAV → AIFF', slug: 'wav-to-aiff', btn: 'btn-teal' },
];

const QUICK_TEXT_TARGETS = [
  { slug: 'txt-to-pdf', label: 'TXT → PDF' },
  { slug: 'md-to-html', label: 'MD → HTML' },
  { slug: 'json-to-csv', label: 'JSON → CSV' },
  { slug: 'srt-to-vtt', label: 'SRT → VTT' },
];

const CATEGORY_BTN_CLASSES = [
  'btn-pink',
  'btn-neon',
  'btn-cyan',
  'btn-lime',
  'btn-violet',
  'btn-coral',
  'btn-teal',
  'btn-pink-yellow',
  'btn-pink',
];

const CATEGORY_TITLE_CLASSES = [
  'text-[#FF2E93] dark:text-[#FF5EB0]',
  'text-amber-600 dark:text-[#FFE600]',
  'text-cyan-600 dark:text-[#22D3EE]',
  'text-emerald-600 dark:text-[#54FF5B]',
  'text-purple-600 dark:text-[#C084FC]',
  'text-orange-600 dark:text-[#FF7A59]',
  'text-teal-600 dark:text-[#2DD4BF]',
  'text-[#FF2E93] dark:text-[#FFE600]',
  'text-pink-600 dark:text-[#FF5EB0]',
];

async function computeFileSha256(file: File): Promise<string> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return '';
    const slice = file.slice(0, Math.min(file.size, 8 * 1024 * 1024));
    const buf = await slice.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .slice(0, 16)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

export const HomePage: React.FC = () => {
  const { t, lang, formatNumber, formatFileSize } = useI18n();
  const { navigate, buildLocalizedPath } = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [favorites, setFavorites] = useState<string[]>(() => getFavorites());
  const [selectedPill, setSelectedPill] = useState<string>('all');
  const [discoveryTab, setDiscoveryTab] = useState<'popular' | 'mostUsed' | 'recent' | 'featured'>('popular');
  const [workflowStep, setWorkflowStep] = useState<0 | 1 | 2>(0);
  const [useCaseTab, setUseCaseTab] = useState<'developers' | 'writers' | 'creators'>('developers');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Dual-mode Hero state (Text/URL + File drop + Instant Pair Cross-Converter)
  const [heroMode, setHeroMode] = useState<'text' | 'url'>('text');
  const [heroText, setHeroText] = useState('');
  const [heroTextTarget, setHeroTextTarget] = useState('txt-to-pdf');
  const [heroUrl, setHeroUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlLoading, setUrlLoading] = useState(false);

  const [dragging, setDragging] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [detectedExt, setDetectedExt] = useState<string>('');
  const [fileSha256, setFileSha256] = useState<string>('');
  const [suggestedTools, setSuggestedTools] = useState<ToolRecord[]>([]);

  const publishedTools = useMemo(() => getPublishedTools(), []);
  const categories = useMemo(() => getCategoriesWithLiveCounts(), []);
  const auditSummary = useMemo(() => getPublicationAuditSummary(), []);

  // Quick Source -> Target Format Pair Matrix from verified tools
  const pairMap = useMemo(() => {
    const map = new Map<string, ToolRecord[]>();
    for (const tool of publishedTools) {
      const src = tool.input_formats[0];
      if (!src) continue;
      if (!map.has(src)) map.set(src, []);
      map.get(src)!.push(tool);
    }
    return map;
  }, [publishedTools]);

  const sourceFormats = useMemo(() => Array.from(pairMap.keys()).sort(), [pairMap]);
  const [matrixFrom, setMatrixFrom] = useState<string>('json');
  const targetToolOptions = useMemo(() => pairMap.get(matrixFrom) || [], [pairMap, matrixFrom]);
  const [matrixSlug, setMatrixSlug] = useState<string>('json-to-csv');

  useEffect(() => {
    if (targetToolOptions.length > 0 && !targetToolOptions.some((tItem) => tItem.slug === matrixSlug)) {
      setMatrixSlug(targetToolOptions[0].slug);
    }
  }, [targetToolOptions, matrixSlug]);

  useEffect(() => {
    applyRouteSeo({
      title: t('seo.homeTitle'),
      description: t('seo.homeDescription'),
      canonicalPath: buildLocalizedPath('/'),
      lang,
      faqs: [
        { question: t('home.faq1Q'), answer: t('home.faq1A') },
        { question: t('home.faq2Q'), answer: t('home.faq2A') },
        { question: t('home.faq3Q'), answer: t('home.faq3A') },
      ],
    });
  }, [lang, t, buildLocalizedPath]);

  const handleToggleFav = (id: string) => {
    setFavorites(toggleFavorite(id));
  };

  const inspectUploadedFile = async (file: File) => {
    setDroppedFile(file);
    const [{ detectedFormat }, sha] = await Promise.all([
      detectMagicFormat(file),
      computeFileSha256(file),
    ]);
    setDetectedExt(detectedFormat);
    setFileSha256(sha);
    setSuggestedTools(suggestToolsForFormat(detectedFormat, 8));
  };

  const handleOpenSuggestedTool = (tool: ToolRecord) => {
    if (droppedFile) {
      setPendingHandoffFiles([droppedFile]);
    }
    navigate(getToolPermalink(tool));
  };

  const handleLaunchHeroText = () => {
    const content = heroText.trim();
    if (!content) return;
    const targetTool = resolveToolBySlug(heroTextTarget);
    const srcExt = targetTool?.input_formats[0] || 'txt';
    const file = new File([content], `pasted-input.${srcExt}`, { type: 'text/plain;charset=utf-8' });
    setPendingHandoffFiles([file]);
    navigate(getToolPermalink(heroTextTarget));
  };

  const handleFetchPublicUrl = async () => {
    setUrlError(null);
    const clean = heroUrl.trim();
    if (!clean) {
      setUrlError(
        lang === 'hi'
          ? 'क्लाइंट-साइड फ़ेच करने के लिए सीधा पब्लिक HTTPS URL दर्ज करें।'
          : 'Enter a direct public HTTPS URL to fetch client-side.'
      );
      return;
    }
    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setUrlError(lang === 'hi' ? 'केवल http/https URL समर्थित हैं।' : 'Only http/https URLs are supported.');
        return;
      }
      setUrlLoading(true);
      const res = await fetch(clean);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const nameFromUrl = parsed.pathname.split('/').pop() || 'remote-file.txt';
      const file = new File([blob], nameFromUrl, { type: blob.type || 'application/octet-stream' });
      await inspectUploadedFile(file);
    } catch {
      setUrlError(
        lang === 'hi'
          ? 'ब्राउज़र से यह URL सीधे लोड नहीं हो सका (लक्ष्य सर्वर CORS ब्लॉक कर सकता है)। कृपया फ़ाइल डाउनलोड करके ड्रॉप ज़ोन में डालें।'
          : 'Could not fetch this URL directly from the browser (target server may block cross-origin CORS requests). Download the file and drop it into the zone instead.'
      );
    } finally {
      setUrlLoading(false);
    }
  };

  const tabTools = useMemo(() => {
    if (discoveryTab === 'popular') {
      return publishedTools.filter((tool) => tool.popular).slice(0, 9);
    }
    if (discoveryTab === 'featured') {
      return publishedTools.filter((tool) => tool.featured).slice(0, 9);
    }
    if (discoveryTab === 'mostUsed') {
      const counts = getUsageCounts();
      const sorted = [...publishedTools].sort(
        (a, b) => (counts[b.tool_id] || 0) - (counts[a.tool_id] || 0) || (a.popular ? -1 : 1)
      );
      return sorted.slice(0, 9);
    }
    const recentIds = getRecentToolIds();
    const recentList = recentIds
      .map((id) => publishedTools.find((tool) => tool.tool_id === id))
      .filter((item): item is ToolRecord => Boolean(item));
    if (recentList.length >= 6) return recentList.slice(0, 9);
    const recentlyAdded = [...publishedTools].sort((a, b) => b.added_order - a.added_order);
    return [...recentList, ...recentlyAdded.filter((r) => !recentIds.includes(r.tool_id))].slice(0, 9);
  }, [publishedTools, discoveryTab]);

  const useCases = useMemo(
    () =>
      [
        {
          id: 'developers' as const,
          label: lang === 'hi' ? 'डेवलपर्स और डेटा' : 'Developers & Data',
          title:
            lang === 'hi'
              ? 'तुरंत स्कीमा, कॉन्फ़िग और सबटाइटल कन्वर्ज़न'
              : 'Instant Schema, Config & Subtitle Transforms',
          summary:
            lang === 'hi'
              ? 'कच्चा JSON, CSV, XML, YAML, TOML, SQL या SRT टेक्स्ट सीधे पेस्ट करें और बिना टैब छोड़े लोकल रूप से कन्वर्ट करें।'
              : 'Paste raw JSON, CSV, XML, YAML, TOML, SQL, or SRT payloads directly into any text-capable workspace and convert locally without leaving your tab.',
          slugs: ['json-to-csv', 'yaml-to-json', 'csv-to-xlsx', 'srt-to-vtt'],
        },
        {
          id: 'writers' as const,
          label: lang === 'hi' ? 'लेखक और दस्तावेज़' : 'Writers & Legal',
          title:
            lang === 'hi'
              ? 'निजी दस्तावेज़ और पांडुलिपि कन्वर्ज़न'
              : 'Private Document & Manuscript Conversion',
          summary:
            lang === 'hi'
              ? 'अपने गोपनीय अनुबंध, PDF, DOCX, RTF और Markdown ड्राफ्ट 100% ब्राउज़र मेमोरी के अंदर सुरक्षित रखें।'
              : 'Keep confidential contracts, PDFs, DOCX manuscripts, RTF notes, and Markdown drafts strictly inside your browser memory with zero remote uploads.',
          slugs: ['txt-to-pdf', 'docx-to-pdf', 'md-to-docx', 'pdf-to-txt'],
        },
        {
          id: 'creators' as const,
          label: lang === 'hi' ? 'मीडिया और क्रिएटर्स' : 'Media & Creators',
          title:
            lang === 'hi'
              ? 'छवियाँ, ऑडियो, फ़ॉन्ट और ई-बुक'
              : 'Images, Uncompressed Audio, Fonts & eBooks',
          summary:
            lang === 'hi'
              ? 'PNG/WEBP/GIF/ICO छवियाँ बदलें, PDF पेज को PNG में निकालें, EPUB/FB2 ई-बुक पैक करें, और WAV/AIFF/CAF ऑडियो कन्वर्ट करें।'
              : 'Transcode PNG/WEBP/GIF/ICO graphics, extract PDF pages to PNG, pack EPUB/FB2 books, unpack WOFF fonts, and convert PCM WAV/AIFF/CAF audio.',
          slugs: ['jpg-to-png', 'pdf-to-png', 'html-to-epub', 'woff-to-ttf'],
        },
      ],
    [lang]
  );

  const activeUseCase = useCases.find((u) => u.id === useCaseTab) || useCases[0];

  const faqItems = [
    { q: t('home.faq1Q'), a: t('home.faq1A') },
    { q: t('home.faq2Q'), a: t('home.faq2A') },
    { q: t('home.faq3Q'), a: t('home.faq3A') },
    {
      q:
        lang === 'hi'
          ? 'कुछ फ़ॉर्मेट सार्वजनिक सूची से बाहर क्यों रखे गए हैं?'
          : 'Why are some formats excluded from public activation?',
      a:
        lang === 'hi'
          ? `कुल ${formatNumber(auditSummary.totalRegistered)} ऑडिट किए गए टूल में से ${formatNumber(
              auditSummary.publishedVerified
            )} सीधे ब्राउज़र में ओपन-सोर्स JS/WASM इंजन से चलते हैं। सर्वर-आधारित कोडेक बाहर रखे गए हैं ताकि कभी नकली आउटपुट न मिले।`
          : `Out of ${formatNumber(auditSummary.totalRegistered)} audited specifications, ${formatNumber(
              auditSummary.publishedVerified
            )} run 100% natively in the browser via open-source JS/WASM engines. Legacy or proprietary server-only codecs remain unpublished so you never hit fake outputs.`,
    },
    {
      q:
        lang === 'hi'
          ? 'क्या मैं फ़ाइल बनाए बिना सीधे टेक्स्ट पेस्ट कर सकता हूँ?'
          : 'Can I paste text directly without creating a file first?',
      a:
        lang === 'hi'
          ? `हाँ। ${formatNumber(
              auditSummary.textCapablePublished
            )} सत्यापित टेक्स्ट, डेटा, दस्तावेज़ और सबटाइटल कन्वर्टर में फ़ाइल अपलोड के साथ लाइव टेक्स्ट पेस्ट वर्कस्पेस भी मिलता है।`
          : `Yes. ${formatNumber(
              auditSummary.textCapablePublished
            )} published text, data, document, and subtitle converters include an interactive Paste / Type Text workspace alongside standard file upload.`,
    },
  ];

  const isHi = lang === 'hi';

  return (
    <main id="main-content" className="bg-slate-50 dark:bg-[#090A0A] text-slate-900 dark:text-white">
      {/* HERO SECTION WITH PINK + YELLOW OBSIDIAN GLOW */}
      <section className="relative overflow-hidden bg-obsidian-orb pt-8 pb-16 sm:pt-12 sm:pb-20 border-b border-slate-200/80 dark:border-white/[0.06]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 space-y-7">
          {/* Sub-Tool Multi-Color Quick-Launch Pill Bar */}
          <div className="flex items-center justify-center w-full min-w-0">
            <div className="inline-flex max-w-full overflow-x-auto items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#121313] p-2 shadow-lg">
              {FLAGSHIP_PILLS.map((pill) => {
                const active = selectedPill === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setSelectedPill(pill.id);
                      if (pill.slug) navigate(getToolPermalink(pill.slug));
                    }}
                    className={`rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? `${pill.btn} shadow-md`
                        : 'border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-[#FF2E93]/60 dark:hover:text-[#FFE600]'
                    }`}
                  >
                    {isHi ? pill.labelHi : pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Centered Hero Headline & Search */}
          <div className="mx-auto max-w-3xl text-center space-y-4">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#FF2E93]/35 bg-gradient-to-r from-[#FF2E93]/15 to-[#FFE600]/15 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[#FF2E93] dark:text-[#FFE600]">
              {t('home.heroEyebrow')}
            </p>
            <h1
              className="font-display font-bold tracking-[-0.025em] text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]"
              style={{ fontSize: 'clamp(2.15rem, 5vw, 3.4rem)' }}
            >
              {t('home.heroTitle')}
            </h1>
            <p className="mx-auto max-w-[660px] text-base sm:text-lg text-slate-600 dark:text-[#9E9E9E] leading-relaxed">
              {t('home.heroSubtitle')}
            </p>

            <div className="pt-2">
              <GlobalSearchBar />
            </div>
          </div>

          {/* Interactive Dual-Mode Workspace Card + Instant Format Pair Matrix */}
          <div className="mx-auto max-w-[1080px] rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#121313] p-5 sm:p-7 shadow-2xl space-y-6">
            {/* Instant Source -> Target Format Pair Matrix */}
            <div className="rounded-xl border border-pink-500/25 dark:border-[#FF2E93]/30 bg-gradient-to-r from-pink-50/80 via-amber-50/70 to-yellow-50/80 dark:from-[#FF2E93]/10 dark:via-[#121313] dark:to-[#FFE600]/10 p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FF2E93] text-white shrink-0">
                  <Zap className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  {t('home.quickPairTitle')}
                </span>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 md:justify-end">
                <select
                  value={matrixFrom}
                  onChange={(e) => setMatrixFrom(e.target.value)}
                  aria-label={t('search.fromFormat')}
                  className="flex-1 sm:flex-none rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#090A0A] px-3 py-2.5 text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-[#FFE600]"
                >
                  {sourceFormats.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt.toUpperCase()}
                    </option>
                  ))}
                </select>
                <ArrowRight className="w-4 h-4 text-[#FF2E93] shrink-0 rtl:rotate-180" />
                <select
                  value={matrixSlug}
                  onChange={(e) => setMatrixSlug(e.target.value)}
                  aria-label={t('search.toFormat')}
                  className="flex-1 sm:flex-none rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#090A0A] px-3 py-2.5 text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-[#FF5EB0]"
                >
                  {targetToolOptions.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.output_formats[0]?.toUpperCase()} ({item.name.replace(/ Converter$/i, '')})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => navigate(getToolPermalink(matrixSlug))}
                  className="btn-pink-yellow w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 min-h-[44px] text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t('common.launchTool')}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left Pane: Paste Text or Public CORS URL */}
              <div className="lg:col-span-6 min-w-0 flex flex-col justify-between space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] p-1">
                    <button
                      type="button"
                      onClick={() => setHeroMode('text')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-all ${
                        heroMode === 'text'
                          ? 'btn-pink shadow-sm'
                          : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>{t('upload.pasteTextTab')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroMode('url')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-all ${
                        heroMode === 'url'
                          ? 'btn-cyan shadow-sm'
                          : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{t('upload.publicUrlTab')}</span>
                    </button>
                  </div>

                  {heroMode === 'text' && (
                    <button
                      type="button"
                      onClick={() =>
                        setHeroText(
                          heroTextTarget === 'json-to-csv'
                            ? '[{"id":1,"file":"report.pdf","status":"verified"},{"id":2,"file":"slides.png","status":"verified"}]'
                            : heroTextTarget === 'srt-to-vtt'
                            ? '1\n00:00:01,000 --> 00:00:04,200\nBrowser-native conversion ready.'
                            : 'GOO CONVERT FILE runs 100% locally inside your browser.\nZero remote uploads. Verified open-source output.'
                        )
                      }
                      className="btn-violet rounded-lg px-3 py-1.5 text-xs cursor-pointer"
                    >
                      {t('upload.loadSample')}
                    </button>
                  )}
                </div>

                {heroMode === 'text' ? (
                  <div className="flex-1 flex flex-col gap-3">
                    <textarea
                      value={heroText}
                      onChange={(e) => setHeroText(e.target.value)}
                      rows={5}
                      placeholder={
                        isHi
                          ? 'यहाँ TXT, Markdown, JSON, CSV, XML, SRT सबटाइटल या HTML पेस्ट करें...'
                          : 'Paste TXT, Markdown, JSON, CSV, XML, SRT subtitles, or HTML snippets here...'
                      }
                      className="w-full flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] p-3.5 text-xs sm:text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#707070] focus:outline-none focus:border-[#FF2E93]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <select
                        value={heroTextTarget}
                        onChange={(e) => setHeroTextTarget(e.target.value)}
                        aria-label="Quick text conversion tool"
                        className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#090A0A] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-[#FFE600]"
                      >
                        {QUICK_TEXT_TARGETS.map((item) => (
                          <option key={item.slug} value={item.slug}>
                            {item.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={!heroText.trim()}
                        onClick={handleLaunchHeroText}
                        className="btn-pink inline-flex items-center gap-2 rounded-xl px-5 py-3 min-h-[44px] text-xs sm:text-sm disabled:opacity-40 cursor-pointer"
                      >
                        <span>{t('upload.openAndConvert')}</span>
                        <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2.5">
                      <p className="text-xs text-slate-600 dark:text-[#9E9E9E] leading-relaxed">
                        {isHi
                          ? 'बिना सर्वर पर सहेजे सीधे अपने ब्राउज़र मेमोरी में पब्लिक स्टैटिक फ़ाइल (CORS-सक्षम) लोड करें।'
                          : 'Fetch a direct public static file (CORS-enabled) right in your browser memory without storing anything on a server.'}
                      </p>
                      <input
                        type="url"
                        value={heroUrl}
                        onChange={(e) => setHeroUrl(e.target.value)}
                        placeholder="https://example.com/data/sample.json"
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3.5 py-2.5 text-xs sm:text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#707070] focus:outline-none focus:border-[#00E0FF]"
                      />
                      {urlError && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 leading-relaxed">{urlError}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={urlLoading}
                      onClick={() => void handleFetchPublicUrl()}
                      className="btn-cyan inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 min-h-[44px] text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
                    >
                      <span>{urlLoading ? t('conversion.processing') : t('upload.publicUrlTab')}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  </div>
                )}
              </div>

              {/* Center Dashed Divider */}
              <div className="lg:col-span-1 flex lg:flex-col items-center justify-center gap-2">
                <div className="flex-1 w-full lg:w-px h-px lg:h-full border-t lg:border-t-0 lg:border-s border-dashed border-slate-300 dark:border-[#2E2E2E]" />
                <span className="rounded-md bg-gradient-to-r from-[#FF2E93] to-[#FFE600] px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-[#090A0A]">
                  OR
                </span>
                <div className="flex-1 w-full lg:w-px h-px lg:h-full border-t lg:border-t-0 lg:border-s border-dashed border-slate-300 dark:border-[#2E2E2E]" />
              </div>

              {/* Right Pane: Drag & Drop Upload Box + SHA-256 Inspector */}
              <div className="lg:col-span-5 min-w-0 flex flex-col">
                <div
                  role="region"
                  aria-label={t('accessibility.dropZoneLabel')}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void inspectUploadedFile(f);
                  }}
                  className={`h-full rounded-xl border-2 border-dashed p-5 flex flex-col justify-center items-center text-center transition-colors ${
                    dragging
                      ? 'border-[#FF2E93] bg-[#FF2E93]/10'
                      : 'border-slate-300 dark:border-[#3F3F3F] bg-slate-50/80 dark:bg-[#090A0A] hover:border-[#FFE600]/70'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void inspectUploadedFile(f);
                    }}
                  />
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#FF2E93]/20 to-[#FFE600]/20 border border-[#FF2E93]/40 text-[#FF2E93] dark:text-[#FFE600] flex items-center justify-center mb-3">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {dragging ? t('upload.dropNow') : t('upload.dragAndDrop')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-1">
                    {t('upload.autoDetectHint')}
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-neon mt-4 inline-flex items-center gap-2 rounded-xl px-6 py-3 min-h-[44px] text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>{t('upload.chooseFile')}</span>
                  </button>

                  {droppedFile && (
                    <div className="mt-4 w-full border-t border-slate-200 dark:border-white/10 pt-3 text-start space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-white truncate">
                          {droppedFile.name}
                        </span>
                        <span className="font-mono text-[#FF2E93] dark:text-[#FFE600] font-bold shrink-0 ms-2">
                          {detectedExt.toUpperCase()} · {formatFileSize(droppedFile.size)}
                        </span>
                      </div>
                      {fileSha256 && (
                        <div className="text-[11px] font-mono text-slate-500 dark:text-[#9E9E9E] truncate">
                          {t('upload.sha256Label')}: <span className="text-cyan-600 dark:text-[#00E0FF]">{fileSha256}…</span>
                        </div>
                      )}
                      {suggestedTools.length === 0 ? (
                        <div className="text-xs text-amber-600 dark:text-amber-400">
                          {t('conversion.unsupportedNotice')}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {suggestedTools.slice(0, 4).map((tool, i) => (
                            <button
                              key={tool.tool_id}
                              type="button"
                              onClick={() => handleOpenSuggestedTool(tool)}
                              className={`${CATEGORY_BTN_CLASSES[i % CATEGORY_BTN_CLASSES.length]} flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold cursor-pointer truncate`}
                            >
                              <span className="truncate">{tool.name.replace(' Converter', '')}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0 ms-1 rtl:rotate-180" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Verified Platform Metrics Bar */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#FF2E93] dark:text-[#FF5EB0]">
                  {formatNumber(auditSummary.publishedVerified)}
                </div>
                <div className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-0.5">
                  {t('home.activeToolsLabel')}
                </div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-[#FFE600]">
                  {formatNumber(auditSummary.textCapablePublished)}
                </div>
                <div className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-0.5">
                  {t('home.textPasteToolsLabel')}
                </div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-cyan-600 dark:text-[#00E0FF]">
                  50
                </div>
                <div className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-0.5">
                  {t('home.supportedLanguagesLabel')}
                </div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-[#54FF5B]">
                  0 KB
                </div>
                <div className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-0.5">
                  {t('home.zeroUploadLabel')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 space-y-20 py-14">
        {/* COMPLETE 21-TOOL PDF & DOCUMENT POWER SUITE (EVERY SCREENSHOT TOOL ACTIVE WITH ITS OWN SIGN) */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#FF2E93] dark:text-[#FFE600]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isHi ? '21 शक्तिशाली PDF और दस्तावेज़ टूल' : '21 REAL CLIENT-SIDE PDF & DOCUMENT TOOLS'}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {isHi ? 'सम्पूर्ण PDF पावर सूट (100% असली और मुफ़्त)' : 'Complete PDF & Document Power Suite'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => navigate('/converters/document/')}
              className="btn-pink-yellow rounded-xl px-5 py-2.5 text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
            >
              {isHi ? 'सभी PDF टूल देखें' : 'Explore Document Suite'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              'compress-pdf',
              'pdf-to-docx',
              'merge-pdf',
              'pdf-to-pptx',
              'pdf-to-xlsx',
              'docx-to-pdf',
              'pptx-to-pdf',
              'xlsx-to-pdf',
              'edit-pdf',
              'images-to-pdf',
              'pdf-to-jpg',
              'pdf-to-png',
              'split-pdf',
              'sign-pdf',
              'rotate-pdf',
              'extract-pdf',
              'freehand-drawing-pdf',
              'add-shapes-arrows-pdf',
              'add-images-pdf',
              'protect-pdf',
              'official-forms-pdf',
            ]
              .map((s) => resolveToolBySlug(s))
              .filter((item): item is ToolRecord => Boolean(item))
              .map((tool) => (
                <ToolCard
                  key={tool.tool_id}
                  tool={tool}
                  isFavorite={favorites.includes(tool.tool_id)}
                  onToggleFavorite={handleToggleFav}
                />
              ))}
          </div>
        </section>

        {/* VERIFIED CONVERTER DISCOVERY TABS (SCREENSHOT-STYLE MULTI-COLOR CARDS) */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {discoveryTab === 'popular'
                ? t('home.popularTitle')
                : discoveryTab === 'mostUsed'
                ? t('home.mostUsedTitle')
                : discoveryTab === 'recent'
                ? t('home.recentTitle')
                : t('home.featuredTitle')}
            </h2>

            <div className="inline-flex max-w-full overflow-x-auto items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-[#121313] border border-slate-200 dark:border-white/[0.08] self-start">
              {(
                [
                  ['popular', t('navigation.popular'), 'btn-pink'],
                  ['mostUsed', t('home.mostUsedTitle'), 'btn-neon'],
                  ['recent', t('home.recentTitle'), 'btn-cyan'],
                  ['featured', t('home.featuredTitle'), 'btn-lime'],
                ] as const
              ).map(([key, label, activeBtn]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDiscoveryTab(key)}
                  className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    discoveryTab === key
                      ? `${activeBtn} shadow-sm`
                      : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {tabTools.map((tool) => (
              <ToolCard
                key={tool.tool_id}
                tool={tool}
                isFavorite={favorites.includes(tool.tool_id)}
                onToggleFavorite={handleToggleFav}
              />
            ))}
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => navigate('/converters/')}
              className="btn-pink-yellow inline-flex items-center gap-2 rounded-xl px-7 py-3.5 min-h-[48px] text-sm cursor-pointer"
            >
              <span>{t('home.browseVerified')} ({formatNumber(auditSummary.publishedVerified)})</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </section>

        {/* CATEGORIES DIRECTORY SECTION WITH DISTINCT COLOR LAUNCH BUTTONS */}
        <section className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {t('home.categoriesTitle')}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/categories/')}
              className="btn-cyan rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('common.viewAll')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {categories.map((cat, idx) => (
              <div
                key={cat.id}
                className="rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#121314] p-5 flex flex-col justify-between gap-4 hover:border-[#FF2E93]/50 transition-all shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`text-lg font-bold ${CATEGORY_TITLE_CLASSES[idx % CATEGORY_TITLE_CLASSES.length]}`}>
                      {t(cat.nameKey)}
                    </h3>
                    <span className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] px-2.5 py-1 text-xs font-mono font-bold text-slate-700 dark:text-[#FFE600] tabular-nums">
                      {formatNumber(cat.active_tools)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#9E9E9E] leading-relaxed">
                    {t(cat.descKey)}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 dark:text-[#707070] tabular-nums font-mono">
                    {formatNumber(cat.active_tools)} / {formatNumber(cat.total_tools)}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(getCategoryPermalink(cat.slug))}
                    className={`${CATEGORY_BTN_CLASSES[idx % CATEGORY_BTN_CLASSES.length]} inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 min-h-[42px] text-xs font-bold cursor-pointer whitespace-nowrap`}
                  >
                    <span>{t('common.launchTool')}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* INTERACTIVE 3-STEP WORKFLOW SECTION */}
        <section id="how-it-works" className="space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('home.howItWorksTitle')}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#9E9E9E]">
              {isHi
                ? 'हर फ़ाइल आपके ब्राउज़र में हेडर सत्यापन, सैंडबॉक्स ट्रांसफ़ॉर्मेशन और आउटपुट सिग्नेचर जाँच से गुजरती है।'
                : 'Every file passes header verification, sandboxed client transformation, and output signature checks inside your browser.'}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 min-w-0 space-y-3">
              {[
                {
                  num: '01',
                  title: t('home.howStep1Title'),
                  desc: t('home.howStep1Desc'),
                  badge: 'btn-pink',
                },
                {
                  num: '02',
                  title: t('home.howStep2Title'),
                  desc: t('home.howStep2Desc'),
                  badge: 'btn-neon',
                },
                {
                  num: '03',
                  title: t('home.howStep3Title'),
                  desc: t('home.howStep3Desc'),
                  badge: 'btn-cyan',
                },
              ].map((step, idx) => {
                const isActive = workflowStep === idx;
                return (
                  <button
                    key={step.num}
                    type="button"
                    onClick={() => setWorkflowStep(idx as 0 | 1 | 2)}
                    className={`w-full text-start rounded-2xl border p-5 transition-all cursor-pointer ${
                      isActive
                        ? 'border-[#FF2E93] dark:border-[#FFE600]/70 bg-white dark:bg-white/[0.06] shadow-lg'
                        : 'border-slate-200 dark:border-white/[0.06] bg-white/60 dark:bg-white/[0.02] hover:dark:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <span
                        className={`font-mono text-xs font-bold px-2.5 py-1.5 rounded-lg tabular-nums ${
                          isActive
                            ? step.badge
                            : 'bg-slate-200 dark:bg-white/[0.08] text-slate-700 dark:text-[#9E9E9E]'
                        }`}
                      >
                        {step.num}
                      </span>
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{step.title}</h3>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-[#9E9E9E] mt-1 leading-relaxed">
                          {step.desc}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Interactive SVG/CSS Mockup Display Stage */}
            <div className="lg:col-span-7 min-w-0 rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-slate-900 dark:bg-[#121313] p-6 sm:p-8 text-white shadow-2xl">
              <div className="rounded-2xl border border-white/10 bg-[#090A0A] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF2E93]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FFE600]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#00E0FF]" />
                  </div>
                  <span className="font-mono text-[11px] text-[#FFE600]">
                    {workflowStep === 0
                      ? 'MAGIC-BYTE + SHA-256 INSPECTOR'
                      : workflowStep === 1
                      ? 'SANDBOXED ENGINE ROUTER'
                      : 'SIGNATURE VERIFIED OUTPUT'}
                  </span>
                </div>

                {workflowStep === 0 && (
                  <div className="space-y-3 py-2">
                    <div className="rounded-xl border border-dashed border-[#FF2E93]/60 bg-[#FF2E93]/10 p-5 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-white">invoice-2026.json</div>
                        <div className="text-xs font-mono text-[#9E9E9E] mt-0.5">
                          Detected: UTF-8 JSON · 14.2 KB · Local Memory
                        </div>
                      </div>
                      <span className="font-mono text-xs text-[#FFE600] font-bold">SAFE HEADER</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs text-[#9E9E9E]">
                      <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] py-2">MIME Checked</div>
                      <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] py-2">SHA-256 Hash</div>
                      <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] py-2">0 Uploads</div>
                    </div>
                  </div>
                )}

                {workflowStep === 1 && (
                  <div className="space-y-3 py-2">
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[#9E9E9E]">Engine</span>
                        <span className="text-[#FF5EB0]">document-core / pdf-lib</span>
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[#9E9E9E]">Mode</span>
                        <span className="text-white">Lazy Dynamic Import (0 KB Server)</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#FF2E93] to-[#FFE600]" />
                      </div>
                    </div>
                  </div>
                )}

                {workflowStep === 2 && (
                  <div className="space-y-3 py-2">
                    <div className="rounded-xl border border-[#FFE600]/45 bg-[#FFE600]/10 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CheckCircle2 className="w-5 h-5 text-[#FFE600] shrink-0" />
                        <div>
                          <div className="text-sm font-semibold text-white">output-converted.pdf</div>
                          <div className="text-xs font-mono text-[#9E9E9E]">
                            Verified %PDF-1.7 signature · 12 ms
                          </div>
                        </div>
                      </div>
                      <span className="btn-pink-yellow rounded-lg px-3.5 py-2 text-xs">{t('common.download')}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* USE CASES TABBED CONTAINER */}
        <section className="rounded-3xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#121313] p-6 sm:p-10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <div className="text-xs font-bold uppercase tracking-[0.12em] text-[#FF2E93] dark:text-[#FFE600]">
                {isHi ? 'हर कार्यप्रवाह के लिए निर्मित' : 'BUILT FOR EVERY WORKFLOW'}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {isHi ? 'विशेष कन्वर्टर सूट एक्सप्लोर करें' : 'Explore Specialized Converter Suites'}
              </h2>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] p-1.5 self-start">
              {useCases.map((u, i) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUseCaseTab(u.id)}
                  className={`rounded-lg px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                    useCaseTab === u.id
                      ? `${CATEGORY_BTN_CLASSES[i]} shadow-sm`
                      : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-4 min-w-0 space-y-3">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">{activeUseCase.title}</h3>
              <p className="text-sm text-slate-600 dark:text-[#9E9E9E] leading-relaxed">{activeUseCase.summary}</p>
            </div>
            <div className="lg:col-span-8 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {activeUseCase.slugs.map((slug) => {
                const tool = resolveToolBySlug(slug);
                if (!tool) return null;
                return (
                  <ToolCard
                    key={tool.tool_id}
                    tool={tool}
                    isFavorite={favorites.includes(tool.tool_id)}
                    onToggleFavorite={handleToggleFav}
                  />
                );
              })}
            </div>
          </div>
        </section>

        {/* KEY ADVANTAGES 6-CARD BENTO GRID WITH PINK->YELLOW DUOTONE ICONS */}
        <section className="space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              {isHi ? 'GOO CONVERT FILE क्यों चुनें' : 'Why GOO CONVERT FILE'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#9E9E9E]">
              {isHi
                ? 'सत्यापित लोकल कन्वर्ज़न, 50-भाषा सुलभता और शून्य सर्वर निर्भरता के लिए डिज़ाइन किया गया।'
                : 'Engineered for verifiable local conversions, multi-script global accessibility, and zero server dependencies.'}
            </p>
          </div>

          <svg width="0" height="0" className="hidden" aria-hidden="true">
            <defs>
              <linearGradient id="gooPinkYellow" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF2E93" />
                <stop offset="100%" stopColor="#FFE600" />
              </linearGradient>
            </defs>
          </svg>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                Icon: ShieldCheck,
                title: isHi ? '100% क्लाइंट-साइड निष्पादन' : '100% Client-Side Execution',
                desc: isHi
                  ? 'फ़ाइलें शुरू से अंत तक आपके ब्राउज़र मेमोरी में रहती हैं। कोई खाता नहीं, कोई कोटा नहीं, शून्य बाहरी अपलोड।'
                  : 'Files stay inside your browser memory from start to finish. No accounts, no quotas, and zero external uploads.',
              },
              {
                Icon: Zap,
                title: isHi ? 'लेज़ी-लोडेड ओपन इंजन' : 'Lazy-Loaded Open Engines',
                desc: isHi
                  ? 'केवल आपके चुने हुए कन्वर्टर का इंजन डायनामिक रूप से लोड होता है, जिससे पेज बेहद तेज़ खुलता है।'
                  : 'Only the engine needed for your active converter loads dynamically, keeping initial page load snappy.',
              },
              {
                Icon: FileCode2,
                title: isHi ? 'टेक्स्ट पेस्ट और बैच ZIP कतार' : 'Text Paste & Batch Queues',
                desc: isHi
                  ? 'कॉपी किए गए Markdown, JSON, CSV, XML, SQL या SRT टेक्स्ट को सीधे कन्वर्ट करें या मल्टी-फ़ाइल ZIP बैच बनाएँ।'
                  : 'Convert copied Markdown, JSON, CSV, XML, SQL, or SRT text directly alongside drag-and-drop multi-file ZIP batches.',
              },
              {
                Icon: Layers,
                title: isHi ? 'SHA-256 और सिग्नेचर सत्यापन' : 'SHA-256 & Format Signatures',
                desc: isHi
                  ? 'पार्सिंग से पहले शून्य-बाइट फ़ाइलें, नकली एक्सटेंशन और असंगत बाइनरी तुरंत ब्लॉक किए जाते हैं।'
                  : 'Blocks zero-byte files, disguised executables, and mismatched binaries while computing local SHA-256 fingerprints.',
              },
              {
                Icon: Globe,
                title: isHi ? 'अंग्रेज़ी, हिन्दी व 50 भाषाएँ (LTR + RTL)' : 'English, Hindi & 50 Languages',
                desc: isHi
                  ? 'शीर्ष बार में 1-क्लिक EN / हिन्दी स्विच और 45 LTR व 5 RTL भाषाओं का पूरा समर्थन।'
                  : 'Instant 1-click EN / हिन्दी toggle in the header plus logical spacing across 45 LTR and 5 RTL languages.',
              },
              {
                Icon: FileText,
                title: isHi ? 'केवल सत्यापित वास्तविक कन्वर्टर' : 'Strict Publication Truth',
                desc: isHi
                  ? 'केवल 100% काम करने वाले सत्यापित ब्राउज़र कन्वर्टर सक्रिय और इंडेक्स किए जाते हैं।'
                  : 'Publicly routes and indexes only verified working browser converters—never stubbed or fake conversions.',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.04] p-6 space-y-3"
              >
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#FF2E93]/30 bg-gradient-to-br from-[#FF2E93]/10 to-[#FFE600]/10">
                  <card.Icon
                    className="w-5 h-5"
                    style={{ stroke: 'url(#gooPinkYellow)' }}
                  />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{card.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-[#9E9E9E] leading-relaxed">{card.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SMOOTH FAQ ACCORDION */}
        <section className="max-w-3xl mx-auto space-y-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-center text-slate-900 dark:text-white">
            {t('home.faqTitle')}
          </h2>
          <div className="space-y-3">
            {faqItems.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  data-open={isOpen ? 'true' : 'false'}
                  className="accordion-item rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.04]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                      {item.q}
                    </span>
                    <Plus
                      className={`w-5 h-5 shrink-0 text-[#FF2E93] dark:text-[#FFE600] transition-transform duration-200 ${
                        isOpen ? 'rotate-45' : ''
                      }`}
                    />
                  </button>
                  <div className="accordion-content">
                    <div className="accordion-inner px-5">
                      <p className="pb-4 text-xs sm:text-sm text-slate-600 dark:text-[#9E9E9E] leading-relaxed">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* RADIAL-GLOW FINAL CTA BANNER + OPTIONAL SPONSORED PARTNER CARD */}
        <section className="space-y-5">
          <div className="relative overflow-hidden rounded-3xl border border-pink-500/25 dark:border-white/10 bg-slate-900 dark:bg-[#121313] px-6 py-12 sm:px-12 sm:py-16 text-center space-y-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(60% 60% at 30% 0%, rgba(255, 46, 147, 0.20) 0%, rgba(18, 19, 19, 0) 70%), radial-gradient(60% 60% at 70% 10%, rgba(255, 230, 0, 0.14) 0%, rgba(18, 19, 19, 0) 75%)',
              }}
            />
            <div className="relative z-10 max-w-2xl mx-auto space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#FFE600]">
                <Sparkles className="w-4 h-4 text-[#FF2E93]" />
                <span>{isHi ? 'प्राइवेट ब्राउज़र टूलकिट' : 'Private Browser Toolkit'}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
                {isHi ? 'सीधे अपने ब्राउज़र में कन्वर्ज़न शुरू करें' : 'Start Converting Directly in Your Browser'}
              </h2>
              <p className="text-sm sm:text-base text-[#9E9E9E]">
                {isHi
                  ? `दस्तावेज़, छवियाँ, डेटा, सबटाइटल, आर्काइव, ई-बुक, फ़ॉन्ट और ऑडियो में ${formatNumber(auditSummary.publishedVerified)} सत्यापित टूल एक्सप्लोर करें।`
                  : `Browse all ${formatNumber(auditSummary.publishedVerified)} verified open-source tools across documents, images, data, subtitles, archives, ebooks, fonts, and uncompressed audio.`}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate('/converters/')}
                  className="btn-pink-yellow inline-flex items-center gap-2 rounded-xl px-7 py-3.5 min-h-[48px] text-sm cursor-pointer"
                >
                  <span>{t('home.browseVerified')}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/security/')}
                  className="btn-cyan inline-flex items-center gap-2 rounded-xl px-6 py-3.5 min-h-[48px] text-sm cursor-pointer"
                >
                  <span>{t('navigation.security')}</span>
                </button>
              </div>
            </div>
          </div>

          <MonetagSponsoredCard slot="firstClickDirectLink" />
          <MonetagSponsoredCard slot="stickyBannerDirectLink" compact />
        </section>
      </div>
    </main>
  );
};
