export type TextDirection = 'ltr' | 'rtl';

export type ReviewStatus = 'verified' | 'machine-translated' | 'needs-native-review';

export interface LanguageDefinition {
  number: number;
  code: string;
  nativeName: string;
  englishName: string;
  direction: TextDirection;
  review_status: ReviewStatus;
  intlLocale: string;
}

export const LANGUAGES: LanguageDefinition[] = [
  { number: 1, code: 'en', nativeName: 'English', englishName: 'English', direction: 'ltr', review_status: 'verified', intlLocale: 'en-US' },
  { number: 2, code: 'zh', nativeName: '中文', englishName: 'Chinese', direction: 'ltr', review_status: 'verified', intlLocale: 'zh-CN' },
  { number: 3, code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', direction: 'ltr', review_status: 'verified', intlLocale: 'hi-IN' },
  { number: 4, code: 'es', nativeName: 'Español', englishName: 'Spanish', direction: 'ltr', review_status: 'verified', intlLocale: 'es-ES' },
  { number: 5, code: 'ar', nativeName: 'العربية', englishName: 'Arabic', direction: 'rtl', review_status: 'verified', intlLocale: 'ar-SA' },
  { number: 6, code: 'fr', nativeName: 'Français', englishName: 'French', direction: 'ltr', review_status: 'verified', intlLocale: 'fr-FR' },
  { number: 7, code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', direction: 'ltr', review_status: 'verified', intlLocale: 'bn-BD' },
  { number: 8, code: 'pt', nativeName: 'Português', englishName: 'Portuguese', direction: 'ltr', review_status: 'verified', intlLocale: 'pt-BR' },
  { number: 9, code: 'ru', nativeName: 'Русский', englishName: 'Russian', direction: 'ltr', review_status: 'verified', intlLocale: 'ru-RU' },
  { number: 10, code: 'ur', nativeName: 'اردو', englishName: 'Urdu', direction: 'rtl', review_status: 'verified', intlLocale: 'ur-PK' },
  { number: 11, code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', direction: 'ltr', review_status: 'verified', intlLocale: 'id-ID' },
  { number: 12, code: 'de', nativeName: 'Deutsch', englishName: 'German', direction: 'ltr', review_status: 'verified', intlLocale: 'de-DE' },
  { number: 13, code: 'ja', nativeName: '日本語', englishName: 'Japanese', direction: 'ltr', review_status: 'verified', intlLocale: 'ja-JP' },
  { number: 14, code: 'pcm', nativeName: 'Naijá', englishName: 'Nigerian Pidgin', direction: 'ltr', review_status: 'needs-native-review', intlLocale: 'en-NG' },
  { number: 15, code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'mr-IN' },
  { number: 16, code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'te-IN' },
  { number: 17, code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', direction: 'ltr', review_status: 'verified', intlLocale: 'tr-TR' },
  { number: 18, code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'ta-IN' },
  { number: 19, code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', direction: 'ltr', review_status: 'verified', intlLocale: 'vi-VN' },
  { number: 20, code: 'ko', nativeName: '한국어', englishName: 'Korean', direction: 'ltr', review_status: 'verified', intlLocale: 'ko-KR' },
  { number: 21, code: 'it', nativeName: 'Italiano', englishName: 'Italian', direction: 'ltr', review_status: 'verified', intlLocale: 'it-IT' },
  { number: 22, code: 'arz', nativeName: 'مصرى', englishName: 'Egyptian Arabic', direction: 'rtl', review_status: 'needs-native-review', intlLocale: 'ar-EG' },
  { number: 23, code: 'th', nativeName: 'ไทย', englishName: 'Thai', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'th-TH' },
  { number: 24, code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'gu-IN' },
  { number: 25, code: 'fa', nativeName: 'فارسی', englishName: 'Persian', direction: 'rtl', review_status: 'verified', intlLocale: 'fa-IR' },
  { number: 26, code: 'pl', nativeName: 'Polski', englishName: 'Polish', direction: 'ltr', review_status: 'verified', intlLocale: 'pl-PL' },
  { number: 27, code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'kn-IN' },
  { number: 28, code: 'bho', nativeName: 'भोजपुरी', englishName: 'Bhojpuri', direction: 'ltr', review_status: 'needs-native-review', intlLocale: 'hi-IN' },
  { number: 29, code: 'ha', nativeName: 'Hausa', englishName: 'Hausa', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'ha-NG' },
  { number: 30, code: 'awa', nativeName: 'अवधी', englishName: 'Awadhi', direction: 'ltr', review_status: 'needs-native-review', intlLocale: 'hi-IN' },
  { number: 31, code: 'my', nativeName: 'မြန်မာ', englishName: 'Burmese', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'my-MM' },
  { number: 32, code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', direction: 'ltr', review_status: 'verified', intlLocale: 'uk-UA' },
  { number: 33, code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', direction: 'ltr', review_status: 'verified', intlLocale: 'nl-NL' },
  { number: 34, code: 'yo', nativeName: 'Yorùbá', englishName: 'Yoruba', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'yo-NG' },
  { number: 35, code: 'su', nativeName: 'Basa Sunda', englishName: 'Sundanese', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'su-ID' },
  { number: 36, code: 'tl', nativeName: 'Tagalog / Filipino', englishName: 'Filipino', direction: 'ltr', review_status: 'verified', intlLocale: 'fil-PH' },
  { number: 37, code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'ml-IN' },
  { number: 38, code: 'mai', nativeName: 'मैथिली', englishName: 'Maithili', direction: 'ltr', review_status: 'needs-native-review', intlLocale: 'hi-IN' },
  { number: 39, code: 'uz', nativeName: 'Oʻzbekcha', englishName: 'Uzbek', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'uz-UZ' },
  { number: 40, code: 'am', nativeName: 'አማርኛ', englishName: 'Amharic', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'am-ET' },
  { number: 41, code: 'sd', nativeName: 'سنڌي / सिन्धी', englishName: 'Sindhi', direction: 'rtl', review_status: 'needs-native-review', intlLocale: 'sd-PK' },
  { number: 42, code: 'ro', nativeName: 'Română', englishName: 'Romanian', direction: 'ltr', review_status: 'verified', intlLocale: 'ro-RO' },
  { number: 43, code: 'ig', nativeName: 'Igbo', englishName: 'Igbo', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'ig-NG' },
  { number: 44, code: 'pa', nativeName: 'ਪੰਜਾਬੀ / पंजाबी', englishName: 'Punjabi', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'pa-IN' },
  { number: 45, code: 'km', nativeName: 'ខ្មែរ', englishName: 'Khmer', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'km-KH' },
  { number: 46, code: 'az', nativeName: 'Azərbaycanca', englishName: 'Azerbaijani', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'az-AZ' },
  { number: 47, code: 'so', nativeName: 'Soomaali', englishName: 'Somali', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'so-SO' },
  { number: 48, code: 'ne', nativeName: 'नेपाली', englishName: 'Nepali', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'ne-NP' },
  { number: 49, code: 'af', nativeName: 'Afrikaans', englishName: 'Afrikaans', direction: 'ltr', review_status: 'verified', intlLocale: 'af-ZA' },
  { number: 50, code: 'si', nativeName: 'සිංහල', englishName: 'Sinhala', direction: 'ltr', review_status: 'machine-translated', intlLocale: 'si-LK' },
];

export const LANGUAGE_MAP: Record<string, LanguageDefinition> = Object.fromEntries(
  LANGUAGES.map((lang) => [lang.code, lang])
);

export const RTL_LANGUAGE_CODES = new Set(
  LANGUAGES.filter((l) => l.direction === 'rtl').map((l) => l.code)
);
