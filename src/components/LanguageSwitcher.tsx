import React, { useMemo, useState } from 'react';
import { Globe, Search, X, Check } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { useRouter } from '../app/RouterContext';

export const LanguageSwitcher: React.FC = () => {
  const { lang, languageDef, setLang, t, availableLanguages } = useI18n();
  const { pathname, buildLocalizedPath } = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableLanguages;
    return availableLanguages.filter(
      (l) =>
        l.nativeName.toLowerCase().includes(q) ||
        l.englishName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [availableLanguages, query]);

  const handleSelect = async (code: string) => {
    await setLang(code);
    const nextUrl = buildLocalizedPath(pathname, code);
    window.history.replaceState({}, '', nextUrl);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {/* Direct 1-click English / Hindi quick toggle */}
      <div
        role="group"
        aria-label="English / Hindi Language Switch"
        className="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.05] p-0.5 shrink-0"
      >
        <button
          type="button"
          onClick={() => void handleSelect('en')}
          className={`rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
            lang === 'en'
              ? 'bg-[#FFE600] text-[#090A0A] shadow-sm'
              : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => void handleSelect('hi')}
          className={`rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
            lang === 'hi'
              ? 'bg-[#FF2E93] text-white shadow-sm'
              : 'text-slate-600 dark:text-[#9E9E9E] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          हिन्दी
        </button>
      </div>

      {/* Full 50-Language Modal Picker */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('accessibility.selectLanguage')}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white hover:border-[#FF2E93] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFE600]"
      >
        <Globe className="w-4 h-4 text-[#FF2E93] dark:text-[#FFE600] shrink-0" />
        <span className="hidden md:inline">{languageDef.nativeName}</span>
        <span className="font-mono text-[11px] text-slate-500 dark:text-[#9E9E9E] uppercase">{languageDef.code}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('accessibility.selectLanguage')}
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121313] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {t('common.language')} (50) — English & हिन्दी Ready
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#9E9E9E] mt-0.5">
                  LTR + RTL · {languageDef.nativeName} ({languageDef.direction.toUpperCase()})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('common.close')}
                className="rounded-lg p-2 text-slate-500 dark:text-[#9E9E9E] hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border-b border-slate-200 dark:border-white/[0.08] px-5 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSelect('en')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                    lang === 'en' ? 'btn-neon' : 'border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.05] text-slate-800 dark:text-white'
                  }`}
                >
                  English (EN)
                </button>
                <button
                  type="button"
                  onClick={() => void handleSelect('hi')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                    lang === 'hi' ? 'btn-pink' : 'border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.05] text-slate-800 dark:text-white'
                  }`}
                >
                  हिन्दी (Hindi)
                </button>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 dark:text-[#707070] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('search.languageSearchPlaceholder')}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] ps-9 pe-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#707070] focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
            </div>

            <div className="overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {filtered.map((item) => {
                const selected = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => void handleSelect(item.code)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#FF2E93] bg-[#FF2E93]/15 text-[#FF2E93] dark:text-[#FFE600]'
                        : 'border-slate-200 dark:border-white/[0.08] hover:border-[#FFE600]/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{item.nativeName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-[#9E9E9E] truncate">
                        {item.englishName} · <span className="font-mono uppercase">{item.code}</span> · {item.direction.toUpperCase()}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#FFE600] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
