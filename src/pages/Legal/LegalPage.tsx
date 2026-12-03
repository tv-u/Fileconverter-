import React, { useEffect } from 'react';
import { useRouter } from '../../app/RouterContext';
import { useI18n } from '../../i18n/I18nContext';
import { applyRouteSeo } from '../../seo/seoManager';

export const LegalPage: React.FC<{ doc: 'privacy' | 'terms' | 'security' | 'about' }> = ({ doc }) => {
  const { t, lang } = useI18n();
  const { buildLocalizedPath } = useRouter();

  const titleKey = `legal.${doc}Title`;
  const bodyKey = `legal.${doc}Body`;

  useEffect(() => {
    applyRouteSeo({
      title: `${t(titleKey)} – GOO CONVERT FILE`,
      description: t(bodyKey).slice(0, 155),
      canonicalPath: buildLocalizedPath(`/${doc}/`),
      lang,
      breadcrumbs: [
        { name: t('seo.breadcrumbHome'), url: buildLocalizedPath('/') },
        { name: t(titleKey), url: buildLocalizedPath(`/${doc}/`) },
      ],
    });
  }, [doc, lang, t, titleKey, bodyKey, buildLocalizedPath]);

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 sm:px-6 pt-10 pb-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
        {t(titleKey)}
      </h1>
      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#121313] p-6 sm:p-8 space-y-4">
        <p className="text-base text-slate-700 dark:text-[#9E9E9E] leading-relaxed">
          {t(bodyKey)}
        </p>
      </div>
    </main>
  );
};
