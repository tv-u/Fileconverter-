import React, { useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import { useRouter } from '../app/RouterContext';
import { useTheme } from '../hooks/useTheme';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n/I18nContext';
import { getCategoryPermalink, getPublicationAuditSummary } from '../services/registryService';

export const Footer: React.FC = () => {
  const { t } = useI18n();
  const { navigate, buildLocalizedPath } = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosModal, setShowIosModal] = useState(false);

  const summary = getPublicationAuditSummary();

  const handleNav = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    navigate(path);
  };

  return (
    <footer className="border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090A0A] mt-20 overflow-hidden">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-14 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-slate-200 dark:border-white/[0.08]">
          <div className="md:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 dark:bg-white/[0.07] border border-slate-300 dark:border-white/15">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M7 7h10l-3.5-3.5M17 17H7l3.5 3.5"
                    stroke="#54FF5B"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span>GOO CONVERT FILE</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-[#9E9E9E] max-w-md leading-relaxed">
              {t('seo.homeDescription')}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={t('accessibility.toggleTheme')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 dark:hover:border-[#54FF5B]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{theme === 'dark' ? t('common.lightMode') : t('common.darkMode')}</span>
              </button>

              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="btn-neon inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('common.installApp')}</span>
                </button>
              )}

              {!isInstalled && !isInstallable && isIOS && (
                <button
                  type="button"
                  onClick={() => setShowIosModal(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('common.installApp')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white mb-4">
              {t('navigation.categories')}
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-[#9E9E9E]">
              {(['document', 'image', 'data', 'subtitle', 'archive', 'ebook'] as const).map((cat) => (
                <li key={cat}>
                  <a
                    href={buildLocalizedPath(getCategoryPermalink(cat))}
                    onClick={(e) => handleNav(e, getCategoryPermalink(cat))}
                    className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors"
                  >
                    {t(`categories.${cat}`)}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white mb-4">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-[#9E9E9E]">
              <li>
                <a href={buildLocalizedPath('/converters/')} onClick={(e) => handleNav(e, '/converters/')} className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors">
                  {t('navigation.allTools')}
                </a>
              </li>
              <li>
                <a href={buildLocalizedPath('/categories/')} onClick={(e) => handleNav(e, '/categories/')} className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors">
                  {t('navigation.categories')}
                </a>
              </li>
              <li>
                <a href={buildLocalizedPath('/security/')} onClick={(e) => handleNav(e, '/security/')} className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors">
                  {t('navigation.security')}
                </a>
              </li>
              <li>
                <a href={buildLocalizedPath('/admin/')} onClick={(e) => handleNav(e, '/admin/')} className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors">
                  {t('navigation.admin')}
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white mb-4">
              {t('security.privacy')}
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-[#9E9E9E]">
              <li>
                <a href={buildLocalizedPath('/privacy/')} onClick={(e) => handleNav(e, '/privacy/')} className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors">
                  {t('navigation.privacy')}
                </a>
              </li>
              <li>
                <a href={buildLocalizedPath('/terms/')} onClick={(e) => handleNav(e, '/terms/')} className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors">
                  {t('navigation.terms')}
                </a>
              </li>
              <li>
                <a href={buildLocalizedPath('/about/')} onClick={(e) => handleNav(e, '/about/')} className="hover:text-emerald-700 dark:hover:text-[#54FF5B] transition-colors">
                  {t('navigation.about')}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-[#707070]">
          <span className="tabular-nums">
            © {new Date().getFullYear()} GOO CONVERT FILE · {summary.publishedVerified} Verified {t('common.tools')} · 50 {t('common.languages')}
          </span>
          <span>100% Client-Side Processing · Zero Uploads</span>
        </div>

        {/* Subtle Oversized Bottom Brand Wordmark */}
        <div
          aria-hidden="true"
          className="pt-6 text-center font-display font-bold tracking-tight text-[clamp(2.25rem,8.5vw,7rem)] leading-none text-slate-900/[0.04] dark:text-white/[0.04] select-none pointer-events-none"
        >
          GOO CONVERT FILE
        </div>
      </div>

      {showIosModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowIosModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#121313] border border-slate-200 dark:border-white/10 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('common.installApp')}</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9E9E9E] leading-relaxed">
              1. Tap Share in Safari.<br />
              2. Select Add to Home Screen.
            </p>
            <button
              type="button"
              onClick={() => setShowIosModal(false)}
              className="mt-4 w-full rounded-lg bg-slate-100 dark:bg-white/[0.08] py-2 text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}
    </footer>
  );
};
