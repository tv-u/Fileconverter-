import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { LANGUAGE_MAP } from '../i18n/language-list';
import { CATEGORY_IDS } from '../services/registryService';

export type RouteMatch =
  | { page: 'home' }
  | { page: 'tools' }
  | { page: 'categories' }
  | { page: 'category'; slug: string }
  | { page: 'tool'; slug: string }
  | { page: 'admin' }
  | { page: 'legal'; doc: 'privacy' | 'terms' | 'security' | 'about' }
  | { page: 'not-found' };

interface RouterContextValue {
  pathname: string;
  route: RouteMatch;
  navigate: (path: string, options?: { replace?: boolean }) => void;
  buildLocalizedPath: (basePath: string, targetLang?: string) => string;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function stripLanguagePrefix(pathname: string): { langPrefix: string | null; cleanPath: string } {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length > 0 && LANGUAGE_MAP[parts[0]]) {
    const rest = '/' + parts.slice(1).join('/');
    return {
      langPrefix: parts[0],
      cleanPath: rest === '/' ? '/' : rest.endsWith('/') ? rest : `${rest}/`,
    };
  }
  const normalized = pathname === '/' ? '/' : pathname.endsWith('/') ? pathname : `${pathname}/`;
  return { langPrefix: null, cleanPath: normalized };
}

export function matchRoute(cleanPath: string): RouteMatch {
  if (cleanPath === '/') return { page: 'home' };
  if (cleanPath === '/tools/' || cleanPath === '/converters/') return { page: 'tools' };
  if (cleanPath === '/categories/') return { page: 'categories' };
  if (cleanPath === '/admin/') return { page: 'admin' };
  if (cleanPath === '/privacy/') return { page: 'legal', doc: 'privacy' };
  if (cleanPath === '/terms/') return { page: 'legal', doc: 'terms' };
  if (cleanPath === '/security/') return { page: 'legal', doc: 'security' };
  if (cleanPath === '/about/') return { page: 'legal', doc: 'about' };

  const catMatch = cleanPath.match(/^\/category\/([^/]+)\/$/);
  if (catMatch) return { page: 'category', slug: catMatch[1] };

  const toolMatch = cleanPath.match(/^\/tools\/([^/]+)\/$/);
  if (toolMatch) return { page: 'tool', slug: toolMatch[1] };

  const convMatch = cleanPath.match(/^\/converters\/([^/]+)\/$/);
  if (convMatch) {
    const segment = convMatch[1];
    if (CATEGORY_IDS.has(segment)) {
      return { page: 'category', slug: segment };
    }
    return { page: 'tool', slug: segment };
  }

  return { page: 'not-found' };
}

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang, setLang } = useI18n();
  const [pathname, setPathname] = useState<string>(() => {
    if (typeof window === 'undefined') return '/';
    const saved = window.sessionStorage.getItem('goo_convert_spa_redirect');
    if (saved) {
      window.sessionStorage.removeItem('goo_convert_spa_redirect');
      window.history.replaceState({}, '', saved);
      return saved.split('?')[0].split('#')[0] || '/';
    }
    return window.location.pathname;
  });

  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname;
      setPathname(nextPath);
      const { langPrefix } = stripLanguagePrefix(nextPath);
      if (langPrefix && langPrefix !== lang) {
        void setLang(langPrefix);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [lang, setLang]);

  const buildLocalizedPath = useCallback(
    (basePath: string, targetLang?: string) => {
      const activeLang = targetLang || lang;
      const { cleanPath } = stripLanguagePrefix(basePath.startsWith('/') ? basePath : `/${basePath}`);
      if (activeLang === 'en') return cleanPath;
      return cleanPath === '/' ? `/${activeLang}/` : `/${activeLang}${cleanPath}`;
    },
    [lang]
  );

  const navigate = useCallback(
    (path: string, options?: { replace?: boolean }) => {
      if (typeof window === 'undefined') return;
      const hashIdx = path.indexOf('#');
      const rawPath = hashIdx >= 0 ? path.slice(0, hashIdx) || '/' : path;
      const hash = hashIdx >= 0 ? path.slice(hashIdx) : '';
      const localized = buildLocalizedPath(rawPath);
      if (options?.replace) {
        window.history.replaceState({}, '', localized + hash);
      } else {
        window.history.pushState({}, '', localized + hash);
      }
      setPathname(localized);
      if (hash) {
        setTimeout(() => {
          document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
        }, 50);
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    },
    [buildLocalizedPath]
  );

  const { cleanPath } = stripLanguagePrefix(pathname);
  const route = matchRoute(cleanPath);

  return (
    <RouterContext.Provider value={{ pathname, route, navigate, buildLocalizedPath }}>
      {children}
    </RouterContext.Provider>
  );
};

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}
