import enDict from './locales/en.json';
import { LANGUAGES, type ReviewStatus } from './language-list';
import { loadAllLocaleDictionaries } from './locale-loader';

export interface LocaleAuditReport {
  code: string;
  nativeName: string;
  englishName: string;
  direction: 'ltr' | 'rtl';
  reviewStatus: ReviewStatus;
  totalKeys: number;
  presentKeys: number;
  missingKeys: string[];
  emptyKeys: string[];
  completenessPercent: number;
}

function flattenKeys(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const keyPath = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(result, flattenKeys(v as Record<string, unknown>, keyPath));
    } else {
      result[keyPath] = v;
    }
  }
  return result;
}

export async function validateAllTranslations(): Promise<LocaleAuditReport[]> {
  const canonical = flattenKeys(enDict as Record<string, unknown>);
  const canonicalKeys = Object.keys(canonical);
  const allDicts = await loadAllLocaleDictionaries();

  return LANGUAGES.map((lang) => {
    const dict = allDicts[lang.code] || {};
    const flat = flattenKeys(dict);
    const missingKeys: string[] = [];
    const emptyKeys: string[] = [];

    for (const key of canonicalKeys) {
      if (!(key in flat)) {
        missingKeys.push(key);
      } else {
        const val = flat[key];
        if (typeof val !== 'string' || val.trim().length === 0 || val === 'undefined') {
          emptyKeys.push(key);
        }
      }
    }

    const validCount = canonicalKeys.length - missingKeys.length - emptyKeys.length;
    const completenessPercent = Math.round((validCount / canonicalKeys.length) * 100);

    return {
      code: lang.code,
      nativeName: lang.nativeName,
      englishName: lang.englishName,
      direction: lang.direction,
      reviewStatus: lang.review_status,
      totalKeys: canonicalKeys.length,
      presentKeys: validCount,
      missingKeys,
      emptyKeys,
      completenessPercent,
    };
  });
}
