export const DEFAULT_LANGUAGE = 'en';
export const LANGUAGE_STORAGE_KEY = 'goo_convert_file_lang';
export const THEME_STORAGE_KEY = 'goo_convert_file_theme';

export const REQUIRED_TRANSLATION_GROUPS = [
  'common',
  'navigation',
  'upload',
  'conversion',
  'errors',
  'settings',
  'search',
  'toolDetails',
  'security',
  'seo',
  'accessibility',
  'notifications',
  'admin',
  'categories',
  'home',
  'legal',
] as const;

export type TranslationGroup = (typeof REQUIRED_TRANSLATION_GROUPS)[number];
