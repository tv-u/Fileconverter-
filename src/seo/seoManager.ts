import { LANGUAGES } from '../i18n/language-list';
import type { CategoryRecord, ToolRecord } from '../registry/schema';

export interface SeoPayload {
  title: string;
  description: string;
  canonicalPath: string;
  noindex?: boolean;
  lang: string;
  breadcrumbs?: { name: string; url: string }[];
  faqs?: { question: string; answer: string }[];
}

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyRouteSeo(payload: SeoPayload): void {
  if (typeof document === 'undefined') return;
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${payload.canonicalPath}`;

  document.title = payload.title;
  setMeta('meta[name="description"]', 'name', 'description', payload.description);
  setMeta('meta[property="og:title"]', 'property', 'og:title', payload.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', payload.description);
  setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', payload.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', payload.description);
  setMeta(
    'meta[name="robots"]',
    'name',
    'robots',
    payload.noindex ? 'noindex, nofollow' : 'index, follow'
  );

  let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.rel = 'canonical';
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.href = canonicalUrl;

  // Update hreflang links cleanly
  document.querySelectorAll('link[data-hreflang="dynamic"]').forEach((el) => el.remove());
  const basePath = payload.canonicalPath.replace(/^\/[a-z]{2,3}(?=\/)/, '') || '/';
  for (const l of LANGUAGES.slice(0, 50)) {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = l.code;
    link.href = l.code === 'en' ? `${origin}${basePath}` : `${origin}/${l.code}${basePath === '/' ? '/' : basePath}`;
    link.setAttribute('data-hreflang', 'dynamic');
    document.head.appendChild(link);
  }

  // Dynamic Breadcrumb + FAQ JSON-LD
  document.querySelectorAll('script[data-seo-ld="dynamic"]').forEach((el) => el.remove());

  if (payload.breadcrumbs && payload.breadcrumbs.length > 0) {
    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.setAttribute('data-seo-ld', 'dynamic');
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: payload.breadcrumbs.map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: b.name,
        item: `${origin}${b.url}`,
      })),
    });
    document.head.appendChild(ld);
  }

  if (payload.faqs && payload.faqs.length > 0) {
    const faqLd = document.createElement('script');
    faqLd.type = 'application/ld+json';
    faqLd.setAttribute('data-seo-ld', 'dynamic');
    faqLd.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: payload.faqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer,
        },
      })),
    });
    document.head.appendChild(faqLd);
  }
}

export function generateLiveSitemapXml(
  tools: ToolRecord[],
  categories: CategoryRecord[],
  baseUrl = 'https://gooconvertfile.github.io'
): string {
  const staticRoutes = ['/', '/converters/', '/categories/', '/privacy/', '/terms/', '/security/', '/about/'];
  const catRoutes = categories.map((c) => `/converters/${c.slug}/`);
  const indexableTools = tools
    .filter((t) => t.status === 'active' && t.seo_status === 'index')
    .map((t) => `/converters/${t.slug}/`);

  const allUrls = [...staticRoutes, ...catRoutes, ...indexableTools];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${allUrls
    .map(
      (u) =>
        `  <url>\n    <loc>${baseUrl}${u}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${u === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
    )
    .join('\n')}\n</urlset>\n`;
}
