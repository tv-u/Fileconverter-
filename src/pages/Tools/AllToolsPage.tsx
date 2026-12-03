import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Star, ClipboardPaste } from 'lucide-react';
import { useRouter } from '../../app/RouterContext';
import { GlobalSearchBar } from '../../components/GlobalSearchBar';
import { ToolCard } from '../../components/ToolCard';
import { useI18n } from '../../i18n/I18nContext';
import type { CategoryId } from '../../registry/schema';
import { applyRouteSeo } from '../../seo/seoManager';
import {
  getCategoriesWithLiveCounts,
  getCategoryPermalink,
  getPublicationAuditSummary,
  getUniqueFormats,
  isToolPublished,
  searchTools,
} from '../../services/registryService';
import { getFavorites, toggleFavorite } from '../../services/userPrefsService';

const PAGE_SIZE = 36;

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

export const AllToolsPage: React.FC<{ initialCategory?: CategoryId | 'all' }> = ({
  initialCategory = 'all',
}) => {
  const { t, lang, formatNumber } = useI18n();
  const { buildLocalizedPath } = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryId | 'all'>(initialCategory);
  const [activeOnly, setActiveOnly] = useState(true);
  const [textOnly, setTextOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'number' | 'popular' | 'alpha'>('number');
  const [fromFormat, setFromFormat] = useState('all');
  const [toFormat, setToFormat] = useState('all');
  const [page, setPage] = useState(1);
  const [favorites, setFavorites] = useState<string[]>(() => getFavorites());

  const categories = useMemo(() => getCategoriesWithLiveCounts(), []);
  const formats = useMemo(() => getUniqueFormats(), []);
  const auditSummary = useMemo(() => getPublicationAuditSummary(), []);

  useEffect(() => {
    setCategory(initialCategory);
    setPage(1);
  }, [initialCategory]);

  const results = useMemo(() => {
    let list = searchTools(query, {
      category,
      activeOnly,
      fromFormat,
      toFormat,
    });
    if (textOnly) {
      list = list.filter((item) => Boolean(item.supportsTextInput));
    }
    if (favoritesOnly) {
      list = list.filter((item) => favorites.includes(item.tool_id));
    }
    if (sortBy === 'popular') {
      list = [...list].sort((a, b) => (b.popular ? 1 : 0) - (a.popular ? 1 : 0) || a.number - b.number);
    } else if (sortBy === 'alpha') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [query, category, activeOnly, textOnly, favoritesOnly, favorites, sortBy, fromFormat, toFormat]);

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleTools = results.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    const catMeta = category !== 'all' ? categories.find((c) => c.id === category) : null;
    const title = catMeta
      ? `${t(catMeta.nameKey)} – GOO CONVERT FILE`
      : `${t('navigation.allTools')} (${formatNumber(auditSummary.publishedVerified)}) – GOO CONVERT FILE`;
    applyRouteSeo({
      title,
      description: catMeta ? t(catMeta.descKey) : t('seo.homeDescription'),
      canonicalPath: buildLocalizedPath(catMeta ? getCategoryPermalink(catMeta.slug) : '/converters/'),
      lang,
    });
  }, [category, categories, lang, t, buildLocalizedPath, auditSummary.publishedVerified, formatNumber]);

  const isHi = lang === 'hi';

  return (
    <main id="main-content" className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-14 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
          {category === 'all' ? t('navigation.allTools') : t(`categories.${category}`)}
        </h1>
        <p className="text-sm text-slate-600 dark:text-[#9E9E9E] tabular-nums">
          {formatNumber(results.length)} {t('search.resultsCount')} ·{' '}
          <span className="text-[#FF2E93] dark:text-[#FFE600] font-bold">
            {formatNumber(results.filter((r) => isToolPublished(r)).length)} {t('home.activeToolsLabel')}
          </span>
          <span aria-hidden="true"> · </span>
          <span>
            {formatNumber(auditSummary.excludedUnsupported)} {isHi ? 'ब्राउज़र-लंबित बाहर' : 'Excluded (Browser-Incompatible)'}
          </span>
        </p>
      </div>

      {/* Multi-Color Quick Category Box Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setCategory('all');
            setPage(1);
          }}
          className={`rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer transition-all ${
            category === 'all'
              ? 'btn-pink-yellow shadow-md'
              : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121313] text-slate-700 dark:text-slate-200 hover:border-[#FF2E93]'
          }`}
        >
          {t('navigation.allTools')} ({formatNumber(auditSummary.publishedVerified)})
        </button>
        {categories.map((cat, idx) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setCategory(cat.id);
              setPage(1);
            }}
            className={`rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer transition-all ${
              category === cat.id
                ? `${CATEGORY_BTN_CLASSES[idx % CATEGORY_BTN_CLASSES.length]} shadow-md`
                : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121313] text-slate-700 dark:text-slate-200 hover:border-[#FFE600]/60'
            }`}
          >
            {t(cat.nameKey)} ({formatNumber(cat.active_tools)})
          </button>
        ))}
      </div>

      {/* Search & Power Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#121313] p-4 sm:p-5 space-y-4">
        <GlobalSearchBar
          initialQuery={query}
          navigateOnSelect={false}
          onQueryChange={(val) => {
            setQuery(val);
            setPage(1);
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.08]">
          <select
            value={fromFormat}
            onChange={(e) => {
              setFromFormat(e.target.value);
              setPage(1);
            }}
            aria-label={t('search.fromFormat')}
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-2.5 text-sm font-medium text-slate-900 dark:text-white"
          >
            <option value="all">{t('search.fromFormat')}: {t('search.allFormats')}</option>
            {formats.map((f) => (
              <option key={f} value={f}>{f.toUpperCase()}</option>
            ))}
          </select>

          <select
            value={toFormat}
            onChange={(e) => {
              setToFormat(e.target.value);
              setPage(1);
            }}
            aria-label={t('search.toFormat')}
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-2.5 text-sm font-medium text-slate-900 dark:text-white"
          >
            <option value="all">{t('search.toFormat')}: {t('search.allFormats')}</option>
            {formats.map((f) => (
              <option key={f} value={f}>{f.toUpperCase()}</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as 'number' | 'popular' | 'alpha');
              setPage(1);
            }}
            aria-label="Sort converters"
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-2.5 text-sm font-medium text-slate-900 dark:text-white"
          >
            <option value="number">{isHi ? 'क्रम: #001 – #2013' : 'Sort: Tool #001 – #2013'}</option>
            <option value="popular">{isHi ? 'लोकप्रिय सबसे पहले' : 'Sort: Popular First'}</option>
            <option value="alpha">{isHi ? 'नाम: A → Z' : 'Sort: A → Z'}</option>
          </select>

          <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] px-3 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => {
                setActiveOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300 accent-[#FF2E93]"
            />
            <span>{t('common.activeOnly')}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setTextOnly((v) => !v);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              textOnly
                ? 'btn-cyan'
                : 'border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#090A0A] text-slate-700 dark:text-slate-200'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>{t('common.textAndFile')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFavoritesOnly((v) => !v);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              favoritesOnly
                ? 'btn-neon'
                : 'border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#090A0A] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>{t('common.favorites')} ({favorites.length})</span>
          </button>
        </div>
      </div>

      {/* Results Grid (3-column spacious layout for screenshot-style ToolCards) */}
      {visibleTools.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#121313] p-10 text-center space-y-2">
          <div className="text-base font-semibold text-slate-900 dark:text-white">{t('search.noResults')}</div>
          <div className="text-sm text-slate-500 dark:text-[#9E9E9E]">{t('search.noResultsHint')}</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleTools.map((tool) => (
            <ToolCard
              key={tool.tool_id}
              tool={tool}
              isFavorite={favorites.includes(tool.tool_id)}
              onToggleFavorite={(id) => setFavorites(toggleFavorite(id))}
            />
          ))}
        </div>
      )}

      {/* Big Multi-Color Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-white/[0.08] text-sm">
          <span className="text-slate-600 dark:text-[#FFE600] font-mono font-bold tabular-nums">
            {safePage} / {totalPages}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-cyan inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 min-h-[42px] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
              <span>{t('common.back')}</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn-pink-yellow inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 min-h-[42px] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <span>{isHi ? 'अगला पेज' : 'Next Page'}</span>
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
