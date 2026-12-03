import React, { useMemo, useState } from 'react';
import { ExternalLink, HeartHandshake, Sparkles, X } from 'lucide-react';
import {
  getMonetagSlotUrl,
  MONETAG_CONFIG,
  MONETAG_DIRECT_LINKS,
  recordSponsoredOpen,
  type MonetagSlot,
} from '../config/monetag';
import { useI18n } from '../i18n/I18nContext';

interface MonetagSponsoredCardProps {
  slot: MonetagSlot;
  className?: string;
  compact?: boolean;
  /** Highlight card immediately after conversion finishes so users notice sponsor without blocking download */
  conversionHighlight?: boolean;
  onDismiss?: () => void;
}

export const MonetagSponsoredCard: React.FC<MonetagSponsoredCardProps> = ({
  slot,
  className = '',
  compact = false,
  conversionHighlight = false,
  onDismiss,
}) => {
  const { lang } = useI18n();
  const [clicked, setClicked] = useState(false);

  const primaryUrl = useMemo(() => getMonetagSlotUrl(slot), [slot]);
  const secondaryUrl = useMemo(() => {
    const idx = MONETAG_DIRECT_LINKS.indexOf(primaryUrl);
    return MONETAG_DIRECT_LINKS[(idx + 1) % MONETAG_DIRECT_LINKS.length];
  }, [primaryUrl]);

  if (!MONETAG_CONFIG.enabled) return null;

  const isHi = lang === 'hi';

  return (
    <aside
      aria-label="Sponsored Partner"
      className={`rounded-2xl border ${
        conversionHighlight
          ? 'border-[#FF2E93]/45 bg-gradient-to-r from-[#FF2E93]/12 via-[#121314] to-[#FFE600]/12 dark:from-[#FF2E93]/15 dark:via-[#121314] dark:to-[#FFE600]/12 shadow-lg'
          : 'border-slate-200 dark:border-white/[0.1] bg-slate-50/90 dark:bg-[#121314]'
      } ${compact ? 'px-4 py-3.5' : 'px-5 py-4'} flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
            conversionHighlight
              ? 'border-[#FFE600]/45 bg-gradient-to-br from-[#FF2E93]/25 to-[#FFE600]/25 text-[#FFE600]'
              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] text-[#FF2E93] dark:text-[#FFE600]'
          }`}
        >
          {conversionHighlight ? <Sparkles className="w-4 h-4" /> : <HeartHandshake className="w-4 h-4" />}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#FF2E93] dark:text-[#FFE600]">
            <span>{isHi ? 'प्रायोजित पार्टनर ऑफर' : 'Sponsored Partner'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-500 dark:text-[#9E9E9E] font-semibold">
              {isHi ? '100% मुफ्त टूल समर्थन' : 'Free Tools Supporter'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 mt-0.5 leading-snug">
            {conversionHighlight
              ? isHi
                ? 'आपकी फ़ाइल तैयार है! नीचे डाउनलोड करें और हमारे पार्टनर ऑफर को खोलकर मुफ्त टूल का समर्थन करें।'
                : 'Your converted file is verified & ready. Opening our verified partner offer helps keep all PDF & conversion tools 100% free.'
              : isHi
              ? 'सभी कन्वर्ज़न 100% मुफ्त और निजी हैं। हमारे प्रायोजित पार्टनर को देखकर प्लेटफ़ॉर्म का समर्थन करें।'
              : 'All file conversions stay 100% free and local in your browser. Visiting our partner offer sustains free tool hosting.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
        <a
          href={primaryUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={() => {
            recordSponsoredOpen();
            setClicked(true);
          }}
          className="btn-pink-yellow inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 min-h-[40px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>
            {clicked
              ? isHi
                ? 'पार्टनर खुला ✓'
                : 'Partner Opened ✓'
              : conversionHighlight
              ? isHi
                ? 'स्पॉन्सर ऑफर देखें'
                : 'Open Partner Offer'
              : isHi
              ? 'मुफ्त टूल सपोर्ट करें'
              : 'Support Free Tools'}
          </span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>

        {conversionHighlight && (
          <a
            href={secondaryUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={() => recordSponsoredOpen()}
            className="btn-cyan inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2.5 min-h-[40px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{isHi ? 'बोनस लिंक' : 'Bonus Offer'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss ad"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  );
};
