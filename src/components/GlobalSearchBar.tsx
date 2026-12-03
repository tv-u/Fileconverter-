import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useRouter } from '../app/RouterContext';
import { useI18n } from '../i18n/I18nContext';
import { getToolPermalink, isToolPublished, searchTools } from '../services/registryService';

interface GlobalSearchBarProps {
  initialQuery?: string;
  onQueryChange?: (q: string) => void;
  navigateOnSelect?: boolean;
}

const POPULAR_SUGGESTIONS = ['TXT to PDF', 'PDF to DOCX', 'JPG to PNG', 'JSON to CSV', 'SRT to VTT', 'ZIP to TAR'];

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  initialQuery = '',
  onQueryChange,
  navigateOnSelect = true,
}) => {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);

  const suggestions = useMemo(() => {
    if (!query.trim()) return [];
    return searchTools(query, { activeOnly: true, limit: 8 });
  }, [query]);

  const handleChange = (val: string) => {
    setQuery(val);
    onQueryChange?.(val);
  };

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-5 h-5 text-slate-400 dark:text-[#707070] absolute start-4 pointer-events-none" />
        <input
          type="search"
          value={query}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && suggestions.length > 0 && navigateOnSelect) {
              navigate(getToolPermalink(suggestions[0]));
            }
          }}
          placeholder={t('search.placeholder')}
          aria-label={t('common.search')}
          className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] ps-12 pe-12 py-3.5 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#707070] shadow-sm focus:outline-none focus:border-emerald-600 dark:focus:border-[#54FF5B] focus:ring-2 focus:ring-emerald-600/20 dark:focus:ring-[#54FF5B]/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => handleChange('')}
            aria-label={t('search.clearSearch')}
            className="absolute end-3 rounded-md p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Popular quick suggestions */}
      <div className="mt-2.5 flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-[#9E9E9E]">
        <span>{t('search.suggestions')}:</span>
        {POPULAR_SUGGESTIONS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => handleChange(item)}
            className="hover:text-emerald-700 dark:hover:text-[#54FF5B] underline underline-offset-2 cursor-pointer"
          >
            {item}
          </button>
        ))}
      </div>

      {/* Autocomplete dropdown */}
      {focused && query.trim().length > 0 && navigateOnSelect && (
        <div className="absolute z-30 mt-2 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121313] shadow-2xl overflow-hidden text-start">
          {suggestions.length === 0 ? (
            <div className="p-4 text-sm text-slate-500 dark:text-[#9E9E9E]">
              <div className="font-medium text-slate-800 dark:text-white">{t('search.noResults')}</div>
              <div className="text-xs mt-1">{t('search.noResultsHint')}</div>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-80 overflow-y-auto">
              {suggestions.map((tool) => {
                const published = isToolPublished(tool);
                return (
                  <li key={tool.tool_id}>
                    <button
                      type="button"
                      onMouseDown={() => navigate(getToolPermalink(tool))}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {tool.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-0.5 tabular-nums">
                          <span className="font-mono">{tool.tool_id}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{t(`categories.${tool.category}`)}</span>
                          <span aria-hidden="true"> · </span>
                          <span className={published ? 'text-emerald-600 dark:text-[#54FF5B] font-medium' : 'text-amber-600 dark:text-amber-400'}>
                            {published ? 'Verified Browser Engine' : t('common.maintenance')}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 dark:text-[#9E9E9E] shrink-0 rtl:rotate-180" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
