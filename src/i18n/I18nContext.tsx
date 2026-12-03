import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY } from './config';
import { resolveTranslationKey } from './fallback';
import { formatDateLocale, formatFileSizeLocale, formatNumberLocale } from './formatters';
import { LANGUAGE_MAP, LANGUAGES, type LanguageDefinition } from './language-list';
import { getCachedDictionary, loadLocaleDictionary } from './locale-loader';

interface I18nContextValue {
  lang: string;
  languageDef: LanguageDefinition;
  dir: 'ltr' | 'rtl';
  setLang: (code: string) => Promise<void>;
  t: (key: string) => string;
  formatNumber: (n: number) => string;
  formatFileSize: (bytes: number) => string;
  formatDate: (d: Date | number | string) => string;
  isLoadingLocale: boolean;
  availableLanguages: LanguageDefinition[];
}

const I18nContext = createContext<I18nContextValue | null>(null);

function detectInitialLanguage(): string {
  // 1. Check URL prefix like /hi/tools/...
  if (typeof window !== 'undefined') {
    const seg = window.location.pathname.split('/').filter(Boolean)[0];
    if (seg && LANGUAGE_MAP[seg]) {
      return seg;
    }
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored && LANGUAGE_MAP[stored]) {
      return stored;
    }
  }
  return DEFAULT_LANGUAGE;
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<string>(detectInitialLanguage);
  const [dict, setDict] = useState<Record<string, unknown>>(() => getCachedDictionary(lang));
  const [isLoadingLocale, setIsLoadingLocale] = useState<boolean>(false);

  const languageDef = LANGUAGE_MAP[lang] || LANGUAGE_MAP[DEFAULT_LANGUAGE];
  const dir = languageDef.direction;

  const applyDocumentAttributes = useCallback((code: string, direction: 'ltr' | 'rtl') => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = code;
      document.documentElement.dir = direction;
    }
  }, []);

  useEffect(() => {
    let active = true;
    applyDocumentAttributes(languageDef.code, languageDef.direction);
    setIsLoadingLocale(true);
    loadLocaleDictionary(languageDef.code).then((loaded) => {
      if (active) {
        setDict(loaded);
        setIsLoadingLocale(false);
      }
    });
    return () => {
      active = false;
    };
  }, [languageDef.code, languageDef.direction, applyDocumentAttributes]);

  const setLang = useCallback(
    async (code: string) => {
      const safeCode = LANGUAGE_MAP[code] ? code : DEFAULT_LANGUAGE;
      const targetDef = LANGUAGE_MAP[safeCode];
      setIsLoadingLocale(true);
      const loaded = await loadLocaleDictionary(safeCode);
      setLangState(safeCode);
      setDict(loaded);
      setIsLoadingLocale(false);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, safeCode);
      }
      applyDocumentAttributes(safeCode, targetDef.direction);
    },
    [applyDocumentAttributes]
  );

  const t = useCallback(
    (key: string): string => {
      const { value } = resolveTranslationKey(dict, key, lang);
      return value;
    },
    [dict, lang]
  );

  const formatNumber = useCallback((n: number) => formatNumberLocale(n, lang), [lang]);
  const formatFileSize = useCallback((b: number) => formatFileSizeLocale(b, lang), [lang]);
  const formatDate = useCallback((d: Date | number | string) => formatDateLocale(d, lang), [lang]);

  return (
    <I18nContext.Provider
      value={{
        lang,
        languageDef,
        dir,
        setLang,
        t,
        formatNumber,
        formatFileSize,
        formatDate,
        isLoadingLocale,
        availableLanguages: LANGUAGES,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
