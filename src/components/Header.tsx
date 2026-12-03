import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, Menu, X, ArrowRight } from 'lucide-react';
import { useRouter } from '../app/RouterContext';
import { useI18n } from '../i18n/I18nContext';
import { getCategoriesWithLiveCounts, getCategoryPermalink, getToolPermalink } from '../services/registryService';
import { LanguageSwitcher } from './LanguageSwitcher';

const FEATURED_CONVERTER_LINKS = [
  { label: 'Compress PDF', slug: 'compress-pdf', badge: 'PDF Suite' },
  { label: 'Merge PDFs', slug: 'merge-pdf', badge: 'PDF Suite' },
  { label: 'PDF to Word', slug: 'pdf-to-docx', badge: 'Document' },
  { label: 'Edit PDF Online', slug: 'edit-pdf', badge: 'PDF Suite' },
  { label: 'Protect PDF', slug: 'protect-pdf', badge: 'Security' },
  { label: 'Sign PDF', slug: 'sign-pdf', badge: 'PDF Suite' },
  { label: 'TXT to PDF', slug: 'txt-to-pdf', badge: 'Text + File' },
  { label: 'JSON to CSV', slug: 'json-to-csv', badge: 'Text + File' },
];

export const Header: React.FC = () => {
  const { t } = useI18n();
  const { route, navigate, buildLocalizedPath } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);

  const categories = useMemo(() => getCategoriesWithLiveCounts().filter((c) => c.active_tools > 0), []);

  const navItems = [
    { label: t('navigation.categories'), path: '/categories/', active: route.page === 'categories' || route.page === 'category' },
    { label: t('navigation.howItWorks'), path: '/#how-it-works', active: false },
    { label: t('navigation.admin'), path: '/admin/', active: route.page === 'admin' },
  ];

  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileOpen(false);
    setMegaOpen(false);
    navigate(path);
  };

  const openMega = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setMegaOpen(true);
  };

  const scheduleCloseMega = () => {
    closeTimer.current = window.setTimeout(() => setMegaOpen(false), 140);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#090A0A]/85 backdrop-blur-md">
      <div className="mx-auto max-w-[1200px] px-3 sm:px-6 h-[72px] flex items-center justify-between gap-2 sm:gap-5">
        {/* Zone 1: Geometric Brand Emblem + Wordmark with Pink-Yellow Accent */}
        <a
          href={buildLocalizedPath('/')}
          onClick={(e) => handleLink(e, '/')}
          className="inline-flex items-center gap-2 font-display text-[13px] sm:text-[17px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-[#090A0A] border border-pink-500/40 shadow-[0_0_12px_rgba(255,46,147,0.25)]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="gooBrandPinkYellow" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FF2E93" />
                  <stop offset="100%" stopColor="#FFE600" />
                </linearGradient>
              </defs>
              <path
                d="M7 7h10l-3.5-3.5M17 17H7l3.5 3.5"
                stroke="url(#gooBrandPinkYellow)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>GOO CONVERT FILE</span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links including Converters Mega-Menu */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-[#9E9E9E]">
          <div
            className="relative"
            onMouseEnter={openMega}
            onMouseLeave={scheduleCloseMega}
          >
            <button
              type="button"
              onClick={() => setMegaOpen((v) => !v)}
              aria-expanded={megaOpen}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white cursor-pointer ${
                route.page === 'tools' || route.page === 'tool'
                  ? 'text-[#FF2E93] dark:text-[#FFE600] font-semibold'
                  : ''
              }`}
            >
              <span>{t('navigation.allTools')}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${megaOpen ? 'rotate-180' : ''}`} />
            </button>

            {megaOpen && (
              <div className="absolute start-1/2 -translate-x-1/2 top-full pt-3 w-[640px] max-w-[92vw] z-50">
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121313] shadow-2xl p-5 grid grid-cols-12 gap-5">
                  <div className="col-span-7 border-e border-slate-100 dark:border-white/[0.08] pe-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#707070] mb-3">
                      {t('navigation.categories')}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {categories.map((cat) => (
                        <a
                          key={cat.id}
                          href={buildLocalizedPath(getCategoryPermalink(cat.id))}
                          onClick={(e) => handleLink(e, getCategoryPermalink(cat.id))}
                          className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                        >
                          <span className="truncate">{t(`categories.${cat.id}`)}</span>
                          <span className="font-mono text-[11px] text-[#FF2E93] dark:text-[#FFE600] tabular-nums">
                            {cat.active_tools}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="col-span-5 flex flex-col justify-between">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#707070] mb-3">
                        Flagship Tools
                      </div>
                      <ul className="space-y-1">
                        {FEATURED_CONVERTER_LINKS.map((item) => (
                          <li key={item.slug}>
                            <a
                              href={buildLocalizedPath(getToolPermalink(item.slug))}
                              onClick={(e) => handleLink(e, getToolPermalink(item.slug))}
                              className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-[#FF2E93] dark:hover:text-[#FFE600]"
                            >
                              <span className="font-medium">{item.label}</span>
                              <span className="text-[10px] font-mono text-slate-400 dark:text-[#707070]">{item.badge}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <a
                      href={buildLocalizedPath('/converters/')}
                      onClick={(e) => handleLink(e, '/converters/')}
                      className="btn-pink-yellow mt-4 inline-flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold transition-all"
                    >
                      <span>{t('home.browseVerified')}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>

          {navItems.map((item) => (
            <a
              key={item.path}
              href={buildLocalizedPath(item.path)}
              onClick={(e) => handleLink(e, item.path)}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                item.active ? 'text-[#FF2E93] dark:text-[#FFE600] font-semibold' : ''
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Quick EN/HI + 50-Language Switcher + Mobile Menu Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <LanguageSwitcher />
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? t('accessibility.closeMenu') : t('accessibility.openMenu')}
            className="md:hidden inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 p-2 text-slate-700 dark:text-white cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#090A0A] px-4 py-3 flex flex-col gap-2">
          <a
            href={buildLocalizedPath('/converters/')}
            onClick={(e) => handleLink(e, '/converters/')}
            className="py-2 text-sm font-semibold text-[#FF2E93] dark:text-[#FFE600]"
          >
            {t('navigation.allTools')}
          </a>
          {navItems.map((item) => (
            <a
              key={item.path}
              href={buildLocalizedPath(item.path)}
              onClick={(e) => handleLink(e, item.path)}
              className="py-2 text-sm font-medium text-slate-700 dark:text-[#9E9E9E] hover:text-[#FFE600]"
            >
              {item.label}
            </a>
          ))}
        </div>
      )}
    </header>
  );
};
