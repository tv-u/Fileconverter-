import JSZip from 'jszip';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileText,
  FolderOpen,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useRouter } from '../../app/RouterContext';
import { MonetagSponsoredCard } from '../../components/MonetagSponsoredCard';
import { PdfStudioControls } from '../../components/PdfStudioControls';
import { ToolCard } from '../../components/ToolCard';
import { ToolSignBadge } from '../../components/ToolSignBadge';
import { executeTextConversion, executeToolConversion, isToolEngineActive } from '../../engines/engineRouter';
import type { PdfFormFieldMeta } from '../../engines/pdfSuiteEngine';
import type { ConversionProgress, ConversionResult, ConversionSettings } from '../../engines/types';
import { useI18n } from '../../i18n/I18nContext';
import { buildZeroCompetitionLongTailKeywords } from '../../seo/keywordGenerator';
import { applyRouteSeo } from '../../seo/seoManager';
import { consumePendingHandoffFiles } from '../../services/pendingFileService';
import {
  getCategoryPermalink,
  getGlobalMaintenanceMode,
  getRelatedTools,
  getToolPermalink,
  resolveToolBySlug,
} from '../../services/registryService';
import {
  addConversionHistory,
  clearConversionHistory,
  getConversionHistory,
  getFavorites,
  incrementToolUsage,
  logPlatformError,
  recordToolVisit,
  submitFeedbackReport,
  toggleFavorite,
  type ConversionHistoryEntry,
} from '../../services/userPrefsService';

interface QueueItem {
  id: string;
  file: File;
  status: 'queued' | 'processing' | 'done' | 'error';
  progress: ConversionProgress;
  result?: ConversionResult;
  customFilename?: string;
  error?: string;
}

function getSampleTextForFormat(format: string): string {
  switch (format) {
    case 'json':
    case 'json5':
    case 'hjson':
      return JSON.stringify(
        [
          { id: 1, name: 'Alpha Report', category: 'document', verified: true },
          { id: 2, name: 'Beta Dataset', category: 'data', verified: true },
        ],
        null,
        2
      );
    case 'csv':
      return 'id,name,category,verified\n1,Alpha Report,document,true\n2,Beta Dataset,data,true\n';
    case 'tsv':
      return 'id\tname\tcategory\tverified\n1\tAlpha Report\tdocument\ttrue\n';
    case 'xml':
      return '<records>\n  <record><id>1</id><name>Alpha Report</name></record>\n  <record><id>2</id><name>Beta Dataset</name></record>\n</records>\n';
    case 'yaml':
    case 'yml':
      return '- id: 1\n  name: Alpha Report\n  verified: true\n- id: 2\n  name: Beta Dataset\n  verified: true\n';
    case 'toml':
      return 'title = "Sample Config"\nversion = 1\n\n[owner]\nname = "GOO CONVERT FILE"\n';
    case 'ini':
    case 'properties':
      return '[app]\nname = GOO CONVERT FILE\nmode = local\n';
    case 'srt':
      return '1\n00:00:01,000 --> 00:00:03,500\nWelcome to GOO CONVERT FILE.\n\n2\n00:00:04,000 --> 00:00:07,200\nAll subtitle cues process locally in your browser.\n';
    case 'vtt':
    case 'webvtt':
      return 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.500\nWelcome to GOO CONVERT FILE.\n\n2\n00:00:04.000 --> 00:00:07.200\nAll subtitle cues process locally in your browser.\n';
    case 'ass':
    case 'ssa':
      return '[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:04.00,Default,,0,0,0,,Browser subtitle test line.\n';
    case 'lrc':
      return '[00:01.50]First lyric timing line\n[00:05.00]Second lyric timing line\n';
    case 'md':
    case 'markdown':
      return '# Sample Document Heading\n\nConvert **Markdown** text privately inside your browser.\n\n- Zero server uploads\n- Real local formatting\n';
    case 'html':
    case 'htm':
      return '<!doctype html><html><body><h1>Sample HTML</h1><p>Client-side conversion ready.</p></body></html>';
    case 'latex':
    case 'tex':
      return '\\section{Sample LaTeX}\nClean mathematical document paragraph.\n';
    default:
      return 'GOO CONVERT FILE sample text input.\nLine two ready for instant local browser conversion.\n';
  }
}

export const ToolWorkspacePage: React.FC<{ slug: string }> = ({ slug }) => {
  const { t, lang, formatFileSize, formatDate } = useI18n();
  const { navigate, buildLocalizedPath } = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const tool = useMemo(() => resolveToolBySlug(slug), [slug]);
  const maintenanceMode = getGlobalMaintenanceMode();
  const relatedTools = useMemo(() => (tool ? getRelatedTools(tool, 8) : []), [tool]);

  const [inputMode, setInputMode] = useState<'file' | 'text'>(() => (tool?.supportsTextInput ? 'text' : 'file'));
  const [textInput, setTextInput] = useState('');
  const [textResult, setTextResult] = useState<ConversionResult | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [textProgress, setTextProgress] = useState<ConversionProgress | null>(null);
  const [textConverting, setTextConverting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => getFavorites());
  const [history, setHistory] = useState<ConversionHistoryEntry[]>(() => getConversionHistory());
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [stickyBannerVisible, setStickyBannerVisible] = useState(true);
  const [detectedPageCount, setDetectedPageCount] = useState<number | null>(null);
  const [acroFormFields, setAcroFormFields] = useState<PdfFormFieldMeta[]>([]);

  const [settings, setSettings] = useState<ConversionSettings>({
    quality: 0.92,
    delimiter: ',',
    prettyPrint: true,
    includeHeader: true,
    fps: 25,
    timeOffsetMs: 0,
    sampleRate: 44100,
    channels: 2,
    pageSize: 'A4',
    fontSize: 11,
    scale: 1.75,
    compressionLevel: 6,
    backgroundColor: '#FFFFFF',
    pdfCompressionMode: 'balanced',
    splitMode: 'range',
    rotationDegrees: 90,
    rotatePagesMode: 'all',
    officialFormTemplate: 'job-application',
  });

  // Canonicalize alias URLs (e.g. /tools/pdf-to-word/ -> /converters/pdf-to-docx/)
  useEffect(() => {
    if (tool && tool.slug !== slug.toLowerCase()) {
      navigate(getToolPermalink(tool), { replace: true });
    }
  }, [tool, slug, navigate]);

  // Reset input mode and consume pending handoff when tool switches
  useEffect(() => {
    if (!tool) return;
    recordToolVisit(tool.tool_id);
    setTextError(null);
    setTextProgress(null);
    setTextResult(null);

    const handoff = consumePendingHandoffFiles();
    if (handoff.length > 0) {
      // If pending file came from hero text launcher and tool supports text, let user inspect/use it or convert in queue
      setInputMode('file');
      setQueue(
        handoff.map((f) => ({
          id: crypto.randomUUID(),
          file: f,
          status: 'queued',
          progress: { stage: 'reading', indeterminate: true },
        }))
      );
    } else {
      setInputMode(tool.supportsTextInput ? 'text' : 'file');
    }

    return () => {
      setQueue((prev) => {
        prev.forEach((item) => {
          if (item.result?.previewUrl) URL.revokeObjectURL(item.result.previewUrl);
        });
        return [];
      });
    };
  }, [tool?.tool_id]);

  // Inspect first queued PDF automatically for page counts and fillable AcroForm fields
  const firstPdfFile = queue[0]?.file;
  useEffect(() => {
    if (!tool || tool.engine !== 'pdf-suite' || !firstPdfFile) {
      setDetectedPageCount(null);
      setAcroFormFields([]);
      return;
    }
    if (!firstPdfFile.name.toLowerCase().endsWith('.pdf')) {
      setDetectedPageCount(null);
      setAcroFormFields([]);
      return;
    }
    let cancelled = false;
    import('../../engines/pdfSuiteEngine')
      .then(({ inspectPdfFile }) => inspectPdfFile(firstPdfFile))
      .then((info) => {
        if (!cancelled) {
          setDetectedPageCount(info.pageCount);
          setAcroFormFields(info.formFields);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetectedPageCount(null);
          setAcroFormFields([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tool?.engine, firstPdfFile]);

  const longTailKeywords = useMemo(
    () => (tool ? buildZeroCompetitionLongTailKeywords(tool, lang) : []),
    [tool, lang]
  );

  // Dynamic SEO & Structured Data
  useEffect(() => {
    if (!tool) return;
    const inputUpper = tool.input_formats.join(', ').toUpperCase();
    const outputUpper = tool.output_formats.join(', ').toUpperCase();
    const faq1Q = `How do I use ${tool.name} without uploading files?`;
    const faq1A = `${t('toolDetails.step1')} ${t('toolDetails.step3')} ${t('toolDetails.step4')}`;
    const faq2Q = t('home.faq1Q');
    const faq2A = t('home.faq1A');
    const canonicalPermalink = getToolPermalink(tool);

    applyRouteSeo({
      title: `${tool.name} – Free Private Client-Side Tool | GOO CONVERT FILE`,
      description: `Use ${tool.name} (${inputUpper} to ${outputUpper}) privately inside your browser with verified output, zero server upload, and instant download.`,
      keywords: longTailKeywords,
      canonicalPath: buildLocalizedPath(canonicalPermalink),
      noindex: tool.seo_status === 'noindex' || !isToolEngineActive(tool),
      lang,
      appCategoryName: 'UtilitiesApplication',
      howToSteps: [
        t('toolDetails.step1'),
        t('toolDetails.step2'),
        t('toolDetails.step3'),
        t('toolDetails.step4'),
      ],
      breadcrumbs: [
        { name: t('seo.breadcrumbHome'), url: buildLocalizedPath('/') },
        { name: t(`categories.${tool.category}`), url: buildLocalizedPath(getCategoryPermalink(tool.category)) },
        { name: tool.name, url: buildLocalizedPath(canonicalPermalink) },
      ],
      faqs: [
        { question: faq1Q, answer: faq1A },
        { question: faq2Q, answer: faq2A },
      ],
    });
  }, [tool, lang, t, buildLocalizedPath, longTailKeywords]);

  const textStats = useMemo(() => {
    const chars = textInput.length;
    const trimmed = textInput.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const lines = textInput ? textInput.split(/\r?\n/).length : 0;
    return { chars, words, lines };
  }, [textInput]);

  if (!tool) {
    return (
      <main id="main-content" className="mx-auto max-w-4xl px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {t('errors.pageNotFound')}
        </h1>
        <button
          type="button"
          onClick={() => navigate('/converters/')}
          className="btn-neon rounded-lg px-5 py-2.5 text-sm cursor-pointer"
        >
          {t('navigation.allTools')}
        </button>
      </main>
    );
  }

  const canConvert = isToolEngineActive(tool) && !maintenanceMode;
  const inputExtList = tool.input_formats.map((f) => `.${f}`).join(',');
  const inputUpper = tool.input_formats.join(', ').toUpperCase();
  const outputUpper = tool.output_formats.join(', ').toUpperCase();

  const addFilesToQueue = (files: FileList | File[]) => {
    const incoming = Array.from(files).map((file) => ({
      id: crypto.randomUUID(),
      file,
      status: 'queued' as const,
      progress: { stage: 'reading' as const, indeterminate: true },
    }));
    setQueue((prev) => [...prev, ...incoming]);
  };

  const removeQueueItem = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.result?.previewUrl) URL.revokeObjectURL(target.result.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const moveQueueFile = (index: number, delta: -1 | 1) => {
    setQueue((prev) => {
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const resetQueue = () => {
    queue.forEach((item) => {
      if (item.result?.previewUrl) URL.revokeObjectURL(item.result.previewUrl);
    });
    setQueue([]);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setTextInput(clip);
    } catch {
      setTextError(
        lang === 'hi'
          ? 'क्लिपबोर्ड एक्सेस प्रतिबंधित है। कृपया बॉक्स में सीधे पेस्ट करें (Ctrl/Cmd+V)।'
          : 'Clipboard access is restricted here. Paste directly into the text box (Ctrl/Cmd+V).'
      );
    }
  };

  const handleCopyPreviewText = async (value: string, id: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Ignore restricted clipboard environments
    }
  };

  const handleConvertText = async () => {
    if (!canConvert || textConverting) return;
    setTextError(null);
    setTextConverting(true);
    setTextProgress({ stage: 'reading', indeterminate: true, detail: 'Preparing text payload...' });
    try {
      const result = await executeTextConversion(tool, textInput, settings, (prog) => {
        setTextProgress(prog);
      });
      if (textResult?.previewUrl) URL.revokeObjectURL(textResult.previewUrl);
      setTextResult(result);
      incrementToolUsage(tool.tool_id);
      addConversionHistory({
        toolId: tool.tool_id,
        toolName: tool.name,
        toolSlug: tool.slug,
        inputFilename: `pasted.${tool.input_formats[0] || 'txt'}`,
        outputFilename: result.filename,
        originalSize: result.originalSize,
        outputSize: result.outputSize,
        elapsedMs: result.elapsedMs,
      });
      setHistory(getConversionHistory());
    } catch (err) {
      const message = err instanceof Error ? err.message : t('errors.conversionError');
      logPlatformError(`tool:${tool.slug}:text`, message, tool.tool_id);
      setTextError(message);
    } finally {
      setTextConverting(false);
    }
  };

  const handleConvertAll = async () => {
    if (!canConvert || queue.length === 0 || isConverting) return;
    setIsConverting(true);
    const controller = new AbortController();
    abortRef.current = controller;

    // Combine multi-file queue directly for Merge PDFs and Convert Images to PDF
    if (tool.slug === 'merge-pdf' || tool.slug === 'images-to-pdf') {
      const primaryItem = queue[0];
      const extraFiles = queue.slice(1).map((q) => q.file);
      setQueue((prev) =>
        prev.map((q) => (q.id === primaryItem.id ? { ...q, status: 'processing', error: undefined } : q))
      );
      try {
        const result = await executeToolConversion(
          tool,
          primaryItem.file,
          { ...settings, extraFiles },
          (progress) => {
            setQueue((prev) => prev.map((q) => (q.id === primaryItem.id ? { ...q, progress } : q)));
          },
          controller.signal
        );
        incrementToolUsage(tool.tool_id);
        addConversionHistory({
          toolId: tool.tool_id,
          toolName: tool.name,
          toolSlug: tool.slug,
          inputFilename: `${queue.length} files (${primaryItem.file.name}...)`,
          outputFilename: result.filename,
          originalSize: result.originalSize,
          outputSize: result.outputSize,
          elapsedMs: result.elapsedMs,
        });
        setHistory(getConversionHistory());
        setQueue((prev) =>
          prev.map((q) =>
            q.id === primaryItem.id
              ? {
                  ...q,
                  status: 'done',
                  result,
                  customFilename: result.filename,
                  progress: { stage: 'completed', percent: 100, indeterminate: false },
                }
              : { ...q, status: 'done', progress: { stage: 'completed', percent: 100, indeterminate: false } }
          )
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : t('errors.conversionError');
        logPlatformError(`tool:${tool.slug}`, message, tool.tool_id);
        setQueue((prev) =>
          prev.map((q) => (q.id === primaryItem.id ? { ...q, status: 'error', error: message } : q))
        );
      }
      setIsConverting(false);
      abortRef.current = null;
      return;
    }

    for (const item of queue) {
      if (controller.signal.aborted) break;
      if (item.status === 'done') continue;

      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'processing', error: undefined } : q
        )
      );

      try {
        const result = await executeToolConversion(
          tool,
          item.file,
          settings,
          (progress) => {
            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? { ...q, progress } : q))
            );
          },
          controller.signal
        );

        incrementToolUsage(tool.tool_id);
        addConversionHistory({
          toolId: tool.tool_id,
          toolName: tool.name,
          toolSlug: tool.slug,
          inputFilename: item.file.name,
          outputFilename: result.filename,
          originalSize: result.originalSize,
          outputSize: result.outputSize,
          elapsedMs: result.elapsedMs,
        });
        setHistory(getConversionHistory());

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'done',
                  result,
                  customFilename: result.filename,
                  progress: { stage: 'completed', percent: 100, indeterminate: false },
                }
              : q
          )
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : t('errors.conversionError');
        logPlatformError(`tool:${tool.slug}`, message, tool.tool_id);
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'error', error: message } : q
          )
        );
      }
    }

    setIsConverting(false);
    abortRef.current = null;
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsConverting(false);
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleDownloadAllZip = async () => {
    const completed = queue.filter((q) => q.status === 'done' && q.result);
    if (completed.length === 0) return;
    const zip = new JSZip();
    completed.forEach((item) => {
      if (item.result) {
        zip.file(item.customFilename || item.result.filename, item.result.blob);
      }
    });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(zipBlob, `${tool.slug}-batch.zip`);
  };

  const completedItems = queue.filter((q) => q.status === 'done' && q.result);

  const renderProgressMeter = (prog: ConversionProgress) => {
    const hasExactPercent = typeof prog.percent === 'number' && !prog.indeterminate;
    return (
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-slate-600 dark:text-[#9E9E9E] tabular-nums">
          <span>{prog.detail || t(`conversion.${prog.stage}`)}</span>
          <span>{hasExactPercent ? `${prog.percent}%` : 'Working locally...'}</span>
        </div>
        <div className="h-2 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
          {hasExactPercent ? (
            <div
              className="h-full bg-emerald-600 dark:bg-[#54FF5B] transition-all duration-150"
              style={{ width: `${prog.percent}%` }}
            />
          ) : (
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#54FF5B] to-[#B7FF6B] animate-pulse" />
          )}
        </div>
      </div>
    );
  };

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-4 sm:px-6 pt-8 pb-16 space-y-10">
      {/* Breadcrumb & Header */}
      <div className="space-y-3">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#9E9E9E]">
          <a
            href={buildLocalizedPath('/')}
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="hover:text-emerald-700 dark:hover:text-[#54FF5B]"
          >
            {t('seo.breadcrumbHome')}
          </a>
          <span aria-hidden="true">/</span>
          <a
            href={buildLocalizedPath(getCategoryPermalink(tool.category))}
            onClick={(e) => {
              e.preventDefault();
              navigate(getCategoryPermalink(tool.category));
            }}
            className="hover:text-emerald-700 dark:hover:text-[#54FF5B]"
          >
            {t(`categories.${tool.category}`)}
          </a>
          <span aria-hidden="true">/</span>
          <span className="text-slate-800 dark:text-white font-medium">{tool.name}</span>
        </nav>

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <ToolSignBadge tool={tool} size="lg" />
            <div className="space-y-2 min-w-0">
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                {tool.name}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-[#9E9E9E]">
                {t('toolDetails.input')}: <span className="font-mono font-bold text-[#FF2E93] dark:text-[#FFE600]">{inputUpper}</span>
                <span aria-hidden="true"> · </span>
                {t('toolDetails.output')}: <span className="font-mono font-bold text-cyan-600 dark:text-[#00E0FF]">{outputUpper}</span>
                <span aria-hidden="true"> · </span>
                {t('toolDetails.maxFileSize')}: <span className="font-mono tabular-nums">{formatFileSize(tool.max_file_size)}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono">{tool.tool_id}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFavorites(toggleFavorite(tool.tool_id))}
            aria-label={t('accessibility.toggleFavorite')}
            className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] p-2.5 text-slate-500 dark:text-[#9E9E9E] hover:text-amber-400 transition-colors cursor-pointer shrink-0"
          >
            <Star className={`w-5 h-5 ${favorites.includes(tool.tool_id) ? 'fill-amber-400 text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Conversion Workspace */}
      {!canConvert ? (
        <section className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {maintenanceMode ? t('admin.maintenanceMode') : 'Unpublished Browser-Incompatible Specification'}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {t('conversion.unsupportedNotice')}
              </p>
            </div>
          </div>

          {relatedTools.length > 0 && (
            <div className="pt-4 border-t border-amber-200 dark:border-amber-900/60 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('conversion.tryVerifiedAlternatives')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {relatedTools.slice(0, 6).map((rel) => (
                  <ToolCard key={rel.tool_id} tool={rel} />
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#121313] p-5 sm:p-7 space-y-6 shadow-xl">
          {/* Input Mode Switcher for Text + File Tools */}
          {tool.supportsTextInput && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-white/[0.08] pb-4">
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setInputMode('text')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                    inputMode === 'text'
                      ? 'btn-pink shadow-sm'
                      : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>{t('upload.pasteTextTab')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('file')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                    inputMode === 'file'
                      ? 'btn-neon shadow-sm'
                      : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{t('upload.chooseFile')} ({inputUpper})</span>
                </button>
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-[#FFE600] tabular-nums">
                {inputMode === 'text'
                  ? `${textStats.chars} chars · ${textStats.words} words · ${textStats.lines} lines`
                  : `${t('upload.batchReady')}`}
              </div>
            </div>
          )}

          {/* TEXT INPUT WORKSPACE */}
          {tool.supportsTextInput && inputMode === 'text' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-600 dark:text-[#9E9E9E]">
                  <span className="font-mono font-bold text-[#FF2E93] dark:text-[#FFE600]">{inputUpper}</span>
                  <span> → </span>
                  <span className="font-mono font-bold text-cyan-600 dark:text-[#00E0FF]">{outputUpper}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePasteFromClipboard()}
                    className="btn-cyan inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>{t('upload.pasteClipboard')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextInput(getSampleTextForFormat(tool.input_formats[0]))}
                    className="btn-violet inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('upload.sampleText')}</span>
                  </button>
                  {textInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setTextInput('');
                        setTextResult(null);
                        setTextError(null);
                      }}
                      className="btn-coral inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('common.clear')}</span>
                    </button>
                  )}
                </div>
              </div>

              <textarea
                aria-label={`Paste ${inputUpper} text`}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                rows={9}
                placeholder={lang === 'hi' ? `यहाँ ${inputUpper} टेक्स्ट पेस्ट करें...` : `Paste ${inputUpper} content here...`}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] p-4 text-xs sm:text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#707070] focus:outline-none focus:border-[#FF2E93]"
              />

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={textConverting || !textInput.trim()}
                  onClick={() => void handleConvertText()}
                  className="btn-pink-yellow inline-flex items-center gap-2 rounded-xl px-7 py-3 min-h-[46px] text-sm disabled:opacity-40 cursor-pointer"
                >
                  <span>{textConverting ? t('conversion.processing') : t('conversion.convert')}</span>
                </button>
              </div>

              {textConverting && textProgress && (
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090A0A] p-4">
                  {renderProgressMeter(textProgress)}
                </div>
              )}

              {textError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3.5 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{textError}</span>
                </div>
              )}

              {textResult && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#FFE600]/45 bg-emerald-50/70 dark:bg-[#121313] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-[#54FF5B] font-bold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {textResult.filename} · {formatFileSize(textResult.outputSize)} ({textResult.elapsedMs} ms)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {textResult.previewText && (
                          <button
                            type="button"
                            onClick={() => void handleCopyPreviewText(textResult.previewText!, 'text-output')}
                            className="btn-cyan inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {copiedId === 'text-output' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedId === 'text-output' ? t('common.copiedOutput') : t('common.copyOutput')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => triggerDownload(textResult.blob, textResult.filename)}
                          className="btn-lime inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Download className="w-4 h-4" />
                          <span>{t('common.download')}</span>
                        </button>
                      </div>
                    </div>

                    {textResult.previewText && (
                      <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] p-3">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-[#9E9E9E] mb-1.5">
                          {t('conversion.outputPreview')}
                        </div>
                        <pre className="text-xs font-mono text-slate-700 dark:text-slate-200 overflow-x-auto max-h-56 whitespace-pre-wrap break-words">
                          {textResult.previewText}
                        </pre>
                      </div>
                    )}
                  </div>
                  <MonetagSponsoredCard slot="conversionCompleteDirectLink" conversionHighlight />
                  <MonetagSponsoredCard slot="downloadDirectLink" compact />
                </div>
              )}
            </div>
          )}

          {/* FILE UPLOAD DROP ZONE */}
          {(!tool.supportsTextInput || inputMode === 'file') && (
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
                if (e.dataTransfer.files?.length) {
                  addFilesToQueue(e.dataTransfer.files);
                }
              }}
              className={`rounded-xl border border-dashed p-8 text-center transition-colors ${
                dragging
                  ? 'border-emerald-600 dark:border-[#54FF5B] bg-emerald-50/60 dark:bg-[#54FF5B]/10'
                  : 'border-slate-300 dark:border-[#3F3F3F] bg-slate-50/70 dark:bg-[#090A0A] hover:border-emerald-500 dark:hover:border-[#54FF5B]/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={inputExtList}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) addFilesToQueue(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="w-12 h-12 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-emerald-600 dark:text-[#54FF5B] flex items-center justify-center mx-auto mb-3">
                <UploadCloud className="w-6 h-6" />
              </div>
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                {dragging ? t('upload.dropNow') : t('upload.dragAndDrop')}
              </p>
              <p className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-1">
                {t('toolDetails.supportedFormats')}: {inputUpper} → {outputUpper} · {t('upload.batchReady')}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-neon mt-4 inline-flex items-center gap-2 rounded-xl px-6 py-3 min-h-[46px] text-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-4 h-4" />
                <span>{t('upload.chooseFiles')}</span>
              </button>
            </div>
          )}

          {/* Interactive PDF Studio Controls (Compress, Merge, Split, Sign, Protect, Edit, Shapes, Forms) */}
          <PdfStudioControls
            tool={tool}
            lang={lang}
            settings={settings}
            setSettings={setSettings}
            detectedPageCount={detectedPageCount}
            acroFormFields={acroFormFields}
            queuedFiles={queue}
            onMoveQueueFile={moveQueueFile}
            onRemoveQueueFile={removeQueueItem}
          />

          {/* Format-Specific Smart Settings */}
          {tool.settings.length > 0 && (
            <div className="border-t border-slate-100 dark:border-white/[0.08] pt-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('settings.title')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {tool.settings.includes('quality') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                      {t('settings.quality')}: {Math.round((settings.quality ?? 0.92) * 100)}%
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round((settings.quality ?? 0.92) * 100)}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, quality: Number(e.target.value) / 100 }))
                      }
                      className="w-full accent-[#54FF5B]"
                    />
                  </label>
                )}
                {tool.settings.includes('resizeWidth') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                      {t('settings.resolution')}
                    </span>
                    <input
                      type="number"
                      min={32}
                      max={4096}
                      placeholder="Auto"
                      value={settings.resizeWidth ?? ''}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          resizeWidth: e.target.value ? Number(e.target.value) : undefined,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                    />
                  </label>
                )}
                {tool.settings.includes('backgroundColor') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                      {t('settings.backgroundColor')}
                    </span>
                    <input
                      type="color"
                      value={settings.backgroundColor || '#FFFFFF'}
                      onChange={(e) => setSettings((s) => ({ ...s, backgroundColor: e.target.value }))}
                      className="block h-9 w-full rounded-lg border border-slate-200 dark:border-white/10 bg-transparent cursor-pointer"
                    />
                  </label>
                )}
                {tool.settings.includes('delimiter') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                      {t('settings.delimiter')}
                    </span>
                    <select
                      value={settings.delimiter || ','}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, delimiter: e.target.value as ',' | ';' | '\t' | '|' }))
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                    >
                      <option value=",">Comma (,)</option>
                      <option value=";">Semicolon (;)</option>
                      <option value={'\t'}>Tab (\t)</option>
                      <option value="|">Pipe (|)</option>
                    </select>
                  </label>
                )}
                {tool.settings.includes('prettyPrint') && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.prettyPrint !== false}
                      onChange={(e) => setSettings((s) => ({ ...s, prettyPrint: e.target.checked }))}
                      className="rounded border-slate-300 accent-[#54FF5B]"
                    />
                    <span>{t('settings.prettyPrint')}</span>
                  </label>
                )}
                {tool.settings.includes('fps') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">{t('settings.fps')}</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={settings.fps || 25}
                      onChange={(e) => setSettings((s) => ({ ...s, fps: Number(e.target.value) || 25 }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                    />
                  </label>
                )}
                {tool.settings.includes('timeOffsetMs') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">{t('settings.timeOffsetMs')}</span>
                    <input
                      type="number"
                      value={settings.timeOffsetMs || 0}
                      onChange={(e) => setSettings((s) => ({ ...s, timeOffsetMs: Number(e.target.value) || 0 }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                    />
                  </label>
                )}
                {tool.settings.includes('sampleRate') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">{t('settings.sampleRate')}</span>
                    <select
                      value={settings.sampleRate || 44100}
                      onChange={(e) => setSettings((s) => ({ ...s, sampleRate: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                    >
                      <option value={22050}>22,050 Hz</option>
                      <option value={44100}>44,100 Hz</option>
                      <option value={48000}>48,000 Hz</option>
                    </select>
                  </label>
                )}
                {tool.settings.includes('compressionLevel') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                      {t('settings.compression')}: {settings.compressionLevel || 6}
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={9}
                      value={settings.compressionLevel || 6}
                      onChange={(e) => setSettings((s) => ({ ...s, compressionLevel: Number(e.target.value) }))}
                      className="w-full accent-[#54FF5B]"
                    />
                  </label>
                )}
                {tool.settings.includes('pageSize') && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">{t('settings.pageSize')}</span>
                    <select
                      value={settings.pageSize || 'A4'}
                      onChange={(e) => setSettings((s) => ({ ...s, pageSize: e.target.value as 'A4' | 'Letter' }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="A4">A4</option>
                      <option value="Letter">Letter</option>
                    </select>
                  </label>
                )}
              </div>
            </div>
          )}

          {/* File Queue & Live Results */}
          {queue.length > 0 && (
            <div className="space-y-4 border-t border-slate-100 dark:border-white/[0.08] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={isConverting}
                    onClick={() => void handleConvertAll()}
                    className="btn-pink-yellow inline-flex items-center gap-2 rounded-xl disabled:opacity-50 px-6 py-3 min-h-[46px] text-sm cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{isConverting ? t('conversion.processing') : t('conversion.convert')}</span>
                  </button>

                  {isConverting && (
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="btn-coral inline-flex items-center gap-1.5 rounded-xl px-5 py-3 text-sm cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>{t('common.cancel')}</span>
                    </button>
                  )}

                  {completedItems.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadAllZip()}
                      className="btn-violet inline-flex items-center gap-1.5 rounded-xl px-5 py-3 text-sm cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Archive className="w-4 h-4" />
                      <span>{t('common.downloadAllZip')}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={resetQueue}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('conversion.convertAnother')}</span>
                </button>
              </div>

              <div className="space-y-3">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#090A0A] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-slate-500 dark:text-[#9E9E9E] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {item.file.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#9E9E9E] tabular-nums">
                            {formatFileSize(item.file.size)}
                            {item.result && (
                              <>
                                <span aria-hidden="true"> → </span>
                                <span className="text-emerald-700 dark:text-[#54FF5B] font-medium">
                                  {formatFileSize(item.result.outputSize)} ({item.result.elapsedMs} ms)
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeQueueItem(item.id)}
                        aria-label={t('accessibility.removeFile')}
                        className="p-1.5 text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Honest Progress */}
                    {item.status === 'processing' && renderProgressMeter(item.progress)}

                    {/* Error */}
                    {item.status === 'error' && (
                      <div className="flex items-start gap-2 text-xs text-red-600 dark:text-red-400">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{item.error}</span>
                      </div>
                    )}

                    {/* Output Rename + Preview + Download */}
                    {item.status === 'done' && item.result && (
                      <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-[#54FF5B] font-medium shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{t('conversion.completed')}</span>
                          </div>
                          <input
                            type="text"
                            aria-label={t('conversion.outputFilename')}
                            value={item.customFilename || item.result.filename}
                            onChange={(e) => {
                              const nextName = e.target.value;
                              setQueue((prev) =>
                                prev.map((q) => (q.id === item.id ? { ...q, customFilename: nextName } : q))
                              );
                            }}
                            className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121313] px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              triggerDownload(
                                item.result!.blob,
                                item.customFilename || item.result!.filename
                              )
                            }
                            className="btn-lime inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 min-h-[42px] text-xs cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Download className="w-4 h-4" />
                            <span>{t('common.download')}</span>
                          </button>
                        </div>

                        {/* Preview */}
                        {item.result.previewType === 'image' && item.result.previewUrl && (
                          <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121313] p-3">
                            <div className="text-[11px] font-medium text-slate-500 dark:text-[#9E9E9E] mb-2">
                              {t('conversion.outputPreview')}
                            </div>
                            <img
                              src={item.result.previewUrl}
                              alt={item.result.filename}
                              className="max-h-72 rounded object-contain mx-auto"
                            />
                          </div>
                        )}
                        {item.result.previewType === 'audio' && item.result.previewUrl && (
                          <audio controls src={item.result.previewUrl} className="w-full" />
                        )}
                        {item.result.previewType === 'video' && item.result.previewUrl && (
                          <video controls src={item.result.previewUrl} className="w-full max-h-72 rounded" />
                        )}
                        {item.result.previewText && (
                          <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121313] p-3">
                            <div className="text-[11px] font-medium text-slate-500 dark:text-[#9E9E9E] mb-1.5">
                              {t('conversion.outputPreview')}
                            </div>
                            <pre className="text-xs font-mono text-slate-700 dark:text-slate-200 overflow-x-auto max-h-52 whitespace-pre-wrap break-words">
                              {item.result.previewText}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {completedItems.length > 0 && (
                <div className="space-y-3">
                  <MonetagSponsoredCard slot="conversionCompleteDirectLink" conversionHighlight />
                  <MonetagSponsoredCard slot="downloadDirectLink" compact />
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {stickyBannerVisible && (
        <MonetagSponsoredCard
          slot="stickyBannerDirectLink"
          compact
          onDismiss={() => setStickyBannerVisible(false)}
        />
      )}

      {/* Step-by-Step Guide & Format Info */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.04] p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t('toolDetails.stepByStep')}
          </h2>
          <ol className="space-y-2 text-sm text-slate-600 dark:text-[#9E9E9E] list-decimal ps-5">
            <li>{t('toolDetails.step1')}</li>
            <li>{t('toolDetails.step2')}</li>
            <li>{t('toolDetails.step3')}</li>
            <li>{t('toolDetails.step4')}</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.04] p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t('toolDetails.formatInfo')}
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-slate-500 dark:text-[#707070]">{t('toolDetails.input')}</dt>
              <dd className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">{inputUpper}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-[#707070]">{t('toolDetails.output')}</dt>
              <dd className="font-mono font-semibold text-emerald-700 dark:text-[#54FF5B] mt-0.5">{outputUpper}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-[#707070]">{t('toolDetails.engine')}</dt>
              <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">{tool.engine}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-[#707070]">Engine License</dt>
              <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                {tool.license || 'MIT / Apache-2.0'}
              </dd>
            </div>
          </dl>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setFeedbackOpen((v) => !v)}
              className="text-xs font-medium text-emerald-700 dark:text-[#54FF5B] hover:underline cursor-pointer"
            >
              {t('admin.reports')} / Feedback
            </button>
            {feedbackOpen && (
              <div className="mt-3 space-y-2">
                {feedbackSent ? (
                  <p className="text-xs text-emerald-600 dark:text-[#54FF5B]">{t('notifications.success')}</p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={feedbackMsg}
                      onChange={(e) => setFeedbackMsg(e.target.value)}
                      placeholder="Report issue or feedback..."
                      className="flex-1 rounded-lg border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs bg-slate-50 dark:bg-[#090A0A] text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!feedbackMsg.trim()) return;
                        submitFeedbackReport('feedback', feedbackMsg.trim(), tool.slug);
                        setFeedbackMsg('');
                        setFeedbackSent(true);
                      }}
                      className="btn-neon rounded-lg px-3 py-1.5 text-xs cursor-pointer"
                    >
                      {t('common.save')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Zero-Competition Long-Tail SEO Workflows */}
      {longTailKeywords.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#121314] p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {lang === 'hi'
              ? `${tool.name} – प्रमुख कार्यप्रवाह और खोज टैग`
              : `${tool.name} – Verified Workflows & Long-Tail Use Cases`}
          </h2>
          <div className="flex flex-wrap gap-2">
            {longTailKeywords.map((kw) => (
              <span
                key={kw}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300"
              >
                {kw}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Local History */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.04] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t('conversion.historyTitle')}
            </h2>
            <button
              type="button"
              onClick={() => {
                clearConversionHistory();
                setHistory([]);
              }}
              className="text-xs text-slate-500 dark:text-[#9E9E9E] hover:text-red-500 cursor-pointer"
            >
              {t('conversion.clearHistory')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="text-slate-500 dark:text-[#707070] border-b border-slate-100 dark:border-white/[0.08]">
                <tr>
                  <th className="py-2 text-start font-medium">{tool.name}</th>
                  <th className="py-2 text-start font-medium">{t('conversion.originalSize')}</th>
                  <th className="py-2 text-start font-medium">{t('conversion.outputSize')}</th>
                  <th className="py-2 text-end font-medium">{t('conversion.elapsedTime')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {history.slice(0, 6).map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 font-mono text-slate-800 dark:text-slate-200">
                      {h.inputFilename} → {h.outputFilename}
                    </td>
                    <td className="py-2 tabular-nums text-slate-500 dark:text-[#9E9E9E]">{formatFileSize(h.originalSize)}</td>
                    <td className="py-2 tabular-nums text-slate-500 dark:text-[#9E9E9E]">{formatFileSize(h.outputSize)}</td>
                    <td className="py-2 tabular-nums text-end text-slate-500 dark:text-[#9E9E9E]">
                      {h.elapsedMs} ms · {formatDate(h.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Related Converters */}
      {relatedTools.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {t('toolDetails.relatedConverters')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {relatedTools.slice(0, 6).map((rel) => (
              <ToolCard key={rel.tool_id} tool={rel} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
