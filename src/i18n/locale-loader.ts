import enDict from './locales/en.json';
import { DEFAULT_LANGUAGE } from './config';
import { LANGUAGE_MAP } from './language-list';

const localeModules = import.meta.glob('./locales/*.json');

const loadedCache: Record<string, Record<string, unknown>> = {
  [DEFAULT_LANGUAGE]: enDict as Record<string, unknown>,
};

export async function loadLocaleDictionary(langCode: string): Promise<Record<string, unknown>> {
  const safeCode = LANGUAGE_MAP[langCode] ? langCode : DEFAULT_LANGUAGE;
  if (loadedCache[safeCode]) {
    return loadedCache[safeCode];
  }
  const loader = localeModules[`./locales/${safeCode}.json`];
  if (!loader) {
    return loadedCache[DEFAULT_LANGUAGE];
  }
  const mod = (await loader()) as { default: Record<string, unknown> };
  loadedCache[safeCode] = mod.default;
  return mod.default;
}

export async function loadAllLocaleDictionaries(): Promise<Record<string, Record<string, unknown>>> {
  const entries = await Promise.all(
    Object.keys(LANGUAGE_MAP).map(async (code) => {
      const dict = await loadLocaleDictionary(code);
      return [code, dict] as const;
    })
  );
  return Object.fromEntries(entries);
}

export function getCachedDictionary(langCode: string): Record<string, unknown> {
  return loadedCache[langCode] || loadedCache[DEFAULT_LANGUAGE];
}
