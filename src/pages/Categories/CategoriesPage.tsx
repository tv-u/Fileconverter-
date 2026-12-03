import React, { useEffect, useMemo } from 'react';
import { ArrowRight, Zap } from 'lucide-react';
import { useRouter } from '../../app/RouterContext';
import { useI18n } from '../../i18n/I18nContext';
import { applyRouteSeo } from '../../seo/seoManager';
import { getCategoriesWithLiveCounts, getCategoryPermalink } from '../../services/registryService';

const CAT_THEMES = [
  { title: 'text-[#FF2E93] dark:text-[#FF5EB0]', btn: 'btn-pink', icon: 'bg-[#FF2E93]/15 text-[#FF2E93]' },
  { title: 'text-amber-600 dark:text-[#FFE600]', btn: 'btn-neon', icon: 'bg-[#FFE600]/15 text-[#FFE600]' },
  { title: 'text-cyan-600 dark:text-[#22D3EE]', btn: 'btn-cyan', icon: 'bg-[#00E0FF]/15 text-[#00E0FF]' },
  { title: 'text-emerald-600 dark:text-[#54FF5B]', btn: 'btn-lime', icon: 'bg-[#54FF5B]/15 text-[#54FF5B]' },
  { title: 'text-purple-600 dark:text-[#C084FC]', btn: 'btn-violet', icon: 'bg-[#A855F7]/15 text-[#C084FC]' },
  { title: 'text-orange-600 dark:text-[#FF7A59]', btn: 'btn-coral', icon: 'bg-[#FF5E3A]/15 text-[#FF7A59]' },
  { title: 'text-teal-600 dark:text-[#2DD4BF]', btn: 'btn-teal', icon: 'bg-[#2DD4BF]/15 text-[#2DD4BF]' },
  { title: 'text-[#FF2E93] dark:text-[#FFE600]', btn: 'btn-pink-yellow', icon: 'bg-[#FF2E93]/15 text-[#FFE600]' },
  { title: 'text-pink-600 dark:text-[#FF5EB0]', btn: 'btn-pink', icon: 'bg-[#FF2E93]/15 text-[#FF2E93]' },
];

export const CategoriesPage: React.FC = () => {
  const { t, lang, formatNumber } = useI18n();
  const { navigate, buildLocalizedPath } = useRouter();
  const categories = useMemo(() => getCategoriesWithLiveCounts(), []);

  useEffect(() => {
    applyRouteSeo({
      title: `${t('navigation.categories')} – GOO CONVERT FILE`,
      description: t('seo.homeDescription'),
      canonicalPath: buildLocalizedPath('/categories/'),
      lang,
      breadcrumbs: [
        { name: t('seo.breadcrumbHome'), url: buildLocalizedPath('/') },
        { name: t('seo.breadcrumbCategories'), url: buildLocalizedPath('/categories/') },
      ],
    });
  }, [lang, t, buildLocalizedPath]);

  return (
    <main id="main-content" className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-14 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
          {t('home.categoriesTitle')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-[#9E9E9E] tabular-nums">
          <span className="text-[#FF2E93] dark:text-[#FFE600] font-bold">
            {formatNumber(categories.reduce((s, c) => s + c.active_tools, 0))} {t('home.activeToolsLabel')}
          </span>{' '}
          · {formatNumber(categories.reduce((s, c) => s + c.total_tools, 0))} {t('home.totalCatalogueLabel')}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {categories.map((cat, idx) => {
          const theme = CAT_THEMES[idx % CAT_THEMES.length];
          const permalink = getCategoryPermalink(cat.slug);
          return (
            <article
              key={cat.id}
              className="rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#121314] p-6 flex flex-col justify-between gap-5 shadow-sm hover:border-[#FF2E93]/60 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${theme.icon}`}>
                    <Zap className="w-4 h-4" />
                  </span>
                  <span className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] px-2.5 py-1 text-xs font-mono font-bold text-amber-700 dark:text-[#FFE600] tabular-nums">
                    {formatNumber(cat.active_tools)} / {formatNumber(cat.total_tools)}
                  </span>
                </div>
                <a
                  href={buildLocalizedPath(permalink)}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(permalink);
                  }}
                  className={`block font-display text-xl font-bold hover:underline ${theme.title}`}
                >
                  {t(cat.nameKey)}
                </a>
                <p className="text-sm text-slate-600 dark:text-[#9E9E9E] leading-relaxed">
                  {t(cat.descKey)}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
                <span className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] px-3 py-2 text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                  /{cat.slug}
                </span>
                <button
                  type="button"
                  onClick={() => navigate(permalink)}
                  className={`${theme.btn} inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 min-h-[42px] text-xs font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer`}
                >
                  <span>{t('common.launchTool')}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
};
