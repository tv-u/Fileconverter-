import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { RouterProvider, useRouter } from './app/RouterContext';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { AdminDashboardPage } from './pages/Admin/AdminDashboardPage';
import { CategoriesPage } from './pages/Categories/CategoriesPage';
import { HomePage } from './pages/Home/HomePage';
import { LegalPage } from './pages/Legal/LegalPage';
import { AllToolsPage } from './pages/Tools/AllToolsPage';
import { ToolWorkspacePage } from './pages/Tools/ToolWorkspacePage';
import type { CategoryId } from './registry/schema';

const VALID_CATEGORIES = new Set<CategoryId>([
  'document',
  'image',
  'video',
  'audio',
  'ebook',
  'data',
  'subtitle',
  'archive',
  'font',
]);

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return online;
}

const NotFoundView: React.FC = () => {
  const { t } = useI18n();
  const { navigate } = useRouter();
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 py-20 text-center space-y-4">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
        404 · {t('errors.pageNotFound')}
      </h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {t('search.noResultsHint')}
      </p>
      <div className="pt-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="btn-neon rounded-lg px-5 py-2.5 text-sm cursor-pointer"
        >
          {t('navigation.home')}
        </button>
      </div>
    </main>
  );
};

const AppShell: React.FC = () => {
  const { t } = useI18n();
  const { route } = useRouter();
  const isOnline = useOnlineStatus();

  const renderPage = () => {
    switch (route.page) {
      case 'home':
        return <HomePage />;
      case 'tools':
        return <AllToolsPage />;
      case 'categories':
        return <CategoriesPage />;
      case 'category': {
        const slug = route.slug as CategoryId;
        if (!VALID_CATEGORIES.has(slug)) return <NotFoundView />;
        return <AllToolsPage initialCategory={slug} />;
      }
      case 'tool':
        return <ToolWorkspacePage slug={route.slug} />;
      case 'admin':
        return <AdminDashboardPage />;
      case 'legal':
        return <LegalPage doc={route.doc} />;
      default:
        return <NotFoundView />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090A0A] text-slate-900 dark:text-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-lg focus:bg-[#54FF5B] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#090A0A]"
      >
        {t('accessibility.skipToContent')}
      </a>

      <Header />

      {!isOnline && (
        <div
          role="status"
          className="border-b border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/60 px-4 py-2 text-center text-xs font-medium text-amber-800 dark:text-amber-200 flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>{t('common.offlineNotice')}</span>
        </div>
      )}

      <div className="flex-1">{renderPage()}</div>

      <Footer />
    </div>
  );
};

export default function App() {
  return (
    <I18nProvider>
      <RouterProvider>
        <AppShell />
      </RouterProvider>
    </I18nProvider>
  );
}
