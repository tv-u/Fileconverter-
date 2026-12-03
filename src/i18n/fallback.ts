import enDict from './locales/en.json';

export type LocaleDictionary = typeof enDict;

const loggedMissingKeys = new Set<string>();

export interface TranslationErrorLog {
  lang: string;
  key: string;
  timestamp: string;
}

const translationErrorBuffer: TranslationErrorLog[] = [];

export function getTranslationErrors(): TranslationErrorLog[] {
  return [...translationErrorBuffer];
}

export function resolveTranslationKey(
  dict: Record<string, unknown>,
  key: string,
  langCode: string
): { value: string; usedFallback: boolean } {
  const parts = key.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      current = undefined;
      break;
    }
  }

  if (typeof current === 'string' && current.trim().length > 0) {
    return { value: current, usedFallback: false };
  }

  // Fallback to English visibly logged
  let enVal: unknown = enDict;
  for (const part of parts) {
    if (enVal && typeof enVal === 'object' && part in enVal) {
      enVal = (enVal as Record<string, unknown>)[part];
    } else {
      enVal = undefined;
      break;
    }
  }

  const cacheKey = `${langCode}:${key}`;
  if (!loggedMissingKeys.has(cacheKey)) {
    loggedMissingKeys.add(cacheKey);
    if (import.meta.env.DEV) {
      console.warn(`[i18n] Missing translation key "${key}" for locale "${langCode}", using English fallback.`);
    }
    translationErrorBuffer.push({
      lang: langCode,
      key,
      timestamp: new Date().toISOString(),
    });
  }

  if (typeof enVal === 'string') {
    return { value: enVal, usedFallback: true };
  }
  return { value: key, usedFallback: true };
}
