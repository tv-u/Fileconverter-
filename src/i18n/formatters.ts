import { LANGUAGE_MAP } from './language-list';

export function formatNumberLocale(value: number, langCode: string): string {
  const intlLocale = LANGUAGE_MAP[langCode]?.intlLocale || 'en-US';
  try {
    return new Intl.NumberFormat(intlLocale).format(value);
  } catch {
    return new Intl.NumberFormat('en-US').format(value);
  }
}

export function formatFileSizeLocale(bytes: number, langCode: string): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let unitIdx = 0;
  let size = bytes;
  while (size >= 1024 && unitIdx < units.length - 1) {
    size /= 1024;
    unitIdx++;
  }
  const intlLocale = LANGUAGE_MAP[langCode]?.intlLocale || 'en-US';
  const formatted = new Intl.NumberFormat(intlLocale, {
    maximumFractionDigits: unitIdx === 0 ? 0 : 2,
  }).format(size);
  return `${formatted} ${units[unitIdx]}`;
}

export function formatDateLocale(dateInput: Date | number | string, langCode: string): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const intlLocale = LANGUAGE_MAP[langCode]?.intlLocale || 'en-US';
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}
