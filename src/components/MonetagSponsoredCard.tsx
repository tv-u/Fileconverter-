import React, { useState } from 'react';
import { ExternalLink, HeartHandshake } from 'lucide-react';
import { MONETAG_CONFIG, recordSponsoredOpen } from '../config/monetag';

interface MonetagSponsoredCardProps {
  slot: 'firstClickDirectLink' | 'downloadDirectLink';
  className?: string;
  compact?: boolean;
}

export const MonetagSponsoredCard: React.FC<MonetagSponsoredCardProps> = ({
  slot,
  className = '',
  compact = false,
}) => {
  const [clicked, setClicked] = useState(false);

  if (!MONETAG_CONFIG.enabled) return null;

  const targetUrl = MONETAG_CONFIG[slot];

  return (
    <aside
      aria-label="Sponsored Partner"
      className={`rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/90 dark:bg-white/[0.03] ${
        compact ? 'px-4 py-3' : 'px-5 py-4'
      } flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] text-emerald-600 dark:text-[#54FF5B]">
          <HeartHandshake className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#707070]">
            <span>Sponsored Partner</span>
            <span aria-hidden="true">·</span>
            <span>Optional Support</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-[#9E9E9E] mt-0.5 leading-snug">
            All file conversions stay 100% free and local in your browser. Visiting our optional partner link helps sustain development.
          </p>
        </div>
      </div>

      <a
        href={targetUrl}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={() => {
          recordSponsoredOpen();
          setClicked(true);
        }}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.06] hover:border-emerald-500 dark:hover:border-[#54FF5B]/60 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white transition-colors whitespace-nowrap shrink-0"
      >
        <span>{clicked ? 'Partner Opened' : 'Support Free Tools'}</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </aside>
  );
};
