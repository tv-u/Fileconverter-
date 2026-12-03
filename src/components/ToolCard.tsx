import React from 'react';
import { ArrowRight, Star, Zap } from 'lucide-react';
import { useRouter } from '../app/RouterContext';
import { useI18n } from '../i18n/I18nContext';
import type { ToolRecord } from '../registry/schema';
import { getToolPermalink, isToolPublished } from '../services/registryService';

interface ToolCardProps {
  tool: ToolRecord;
  isFavorite?: boolean;
  onToggleFavorite?: (toolId: string) => void;
}

interface CardColorTheme {
  borderHover: string;
  iconBg: string;
  iconText: string;
  pillBg: string;
  pillText: string;
  titleColor: string;
  btnClass: string;
}

// Rotating vivid themes so every tool card and big Launch button stands out distinctly
const CARD_COLOR_THEMES: CardColorTheme[] = [
  {
    borderHover: 'hover:border-[#FF2E93]/70',
    iconBg: 'bg-[#FF2E93]/15 border-[#FF2E93]/35',
    iconText: 'text-[#FF2E93]',
    pillBg: 'bg-[#FF2E93]/15 border-[#FF2E93]/35',
    pillText: 'text-[#FF5EB0] dark:text-[#FF74BC]',
    titleColor: 'text-[#FF2E93] dark:text-[#FF5EB0]',
    btnClass: 'btn-pink',
  },
  {
    borderHover: 'hover:border-[#FFE600]/70',
    iconBg: 'bg-[#FFE600]/15 border-[#FFE600]/35',
    iconText: 'text-amber-600 dark:text-[#FFE600]',
    pillBg: 'bg-[#FFE600]/15 border-[#FFE600]/35',
    pillText: 'text-amber-700 dark:text-[#FFE600]',
    titleColor: 'text-amber-600 dark:text-[#FFE600]',
    btnClass: 'btn-neon',
  },
  {
    borderHover: 'hover:border-[#00E0FF]/70',
    iconBg: 'bg-[#00E0FF]/15 border-[#00E0FF]/35',
    iconText: 'text-cyan-600 dark:text-[#00E0FF]',
    pillBg: 'bg-[#00E0FF]/15 border-[#00E0FF]/35',
    pillText: 'text-cyan-700 dark:text-[#38BDF8]',
    titleColor: 'text-cyan-600 dark:text-[#22D3EE]',
    btnClass: 'btn-cyan',
  },
  {
    borderHover: 'hover:border-[#54FF5B]/70',
    iconBg: 'bg-[#54FF5B]/15 border-[#54FF5B]/35',
    iconText: 'text-emerald-600 dark:text-[#54FF5B]',
    pillBg: 'bg-[#54FF5B]/15 border-[#54FF5B]/35',
    pillText: 'text-emerald-700 dark:text-[#54FF5B]',
    titleColor: 'text-emerald-600 dark:text-[#54FF5B]',
    btnClass: 'btn-lime',
  },
  {
    borderHover: 'hover:border-[#A855F7]/70',
    iconBg: 'bg-[#A855F7]/15 border-[#A855F7]/35',
    iconText: 'text-purple-600 dark:text-[#C084FC]',
    pillBg: 'bg-[#A855F7]/15 border-[#A855F7]/35',
    pillText: 'text-purple-700 dark:text-[#D8B4FE]',
    titleColor: 'text-purple-600 dark:text-[#C084FC]',
    btnClass: 'btn-violet',
  },
  {
    borderHover: 'hover:border-[#FF5E3A]/70',
    iconBg: 'bg-[#FF5E3A]/15 border-[#FF5E3A]/35',
    iconText: 'text-orange-600 dark:text-[#FF7A59]',
    pillBg: 'bg-[#FF5E3A]/15 border-[#FF5E3A]/35',
    pillText: 'text-orange-700 dark:text-[#FF9E80]',
    titleColor: 'text-orange-600 dark:text-[#FF7A59]',
    btnClass: 'btn-coral',
  },
  {
    borderHover: 'hover:border-[#2DD4BF]/70',
    iconBg: 'bg-[#2DD4BF]/15 border-[#2DD4BF]/35',
    iconText: 'text-teal-600 dark:text-[#2DD4BF]',
    pillBg: 'bg-[#2DD4BF]/15 border-[#2DD4BF]/35',
    pillText: 'text-teal-700 dark:text-[#5EEAD4]',
    titleColor: 'text-teal-600 dark:text-[#2DD4BF]',
    btnClass: 'btn-teal',
  },
  {
    borderHover: 'hover:border-[#FF2E93]/70',
    iconBg: 'bg-gradient-to-br from-[#FF2E93]/20 to-[#FFE600]/20 border-[#FFE600]/40',
    iconText: 'text-[#FF2E93] dark:text-[#FFE600]',
    pillBg: 'bg-[#FF2E93]/15 border-[#FFE600]/35',
    pillText: 'text-pink-700 dark:text-[#FFE600]',
    titleColor: 'text-[#FF2E93] dark:text-[#FFE600]',
    btnClass: 'btn-pink-yellow',
  },
];

export const ToolCard: React.FC<ToolCardProps> = ({ tool, isFavorite, onToggleFavorite }) => {
  const { t, lang } = useI18n();
  const { navigate, buildLocalizedPath } = useRouter();
  const isActive = isToolPublished(tool);
  const permalink = getToolPermalink(tool);

  const theme = CARD_COLOR_THEMES[(tool.number - 1) % CARD_COLOR_THEMES.length];
  const srcFmt = tool.input_formats[0]?.toUpperCase() || '';
  const dstFmt = tool.output_formats[0]?.toUpperCase() || '';
  const shortTitle = tool.name.replace(/ Converter$/i, '');
  const formattedIndex = `#${String(tool.number).padStart(3, '0')}`;

  const summaryText =
    lang === 'hi'
      ? `सीधे अपने ब्राउज़र में ${srcFmt} को ${dstFmt} फ़ॉर्मेट में तेज़, निजी और बिना सर्वर अपलोड के कन्वर्ट करें।`
      : `Client-side ${srcFmt} to ${dstFmt} conversion with instant browser processing, zero upload delay, and verified output.`;

  return (
    <article
      className={`group rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#121314] p-5 flex flex-col justify-between gap-4 shadow-sm hover:shadow-xl transition-all ${theme.borderHover}`}
    >
      {/* Top Row: Lightning Icon + Category Tag + #Number + Non-Overlapping Favorite Star */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border shrink-0 ${theme.iconBg} ${theme.iconText}`}
          >
            <Zap className="w-4 h-4" />
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider truncate ${theme.pillBg} ${theme.pillText}`}
          >
            {t(`categories.${tool.category}`)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] px-2 py-1 text-[11px] font-mono font-bold text-amber-700 dark:text-[#FFE600] tabular-nums">
            {formattedIndex}
          </span>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(tool.tool_id)}
              aria-label={t('accessibility.toggleFavorite')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090A0A] text-slate-400 dark:text-[#9E9E9E] hover:text-[#FFE600] hover:border-[#FFE600]/50 transition-colors cursor-pointer"
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-[#FFE600] text-[#FFE600]' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Main Title + 2-Line Description */}
      <div className="space-y-2">
        <a
          href={buildLocalizedPath(permalink)}
          onClick={(e) => {
            e.preventDefault();
            navigate(permalink);
          }}
          className={`block font-display text-lg sm:text-xl font-bold tracking-tight leading-snug hover:underline ${theme.titleColor}`}
        >
          {shortTitle}
        </a>
        <p className="text-xs sm:text-[13px] text-slate-600 dark:text-[#9E9E9E] leading-relaxed line-clamp-2">
          {summaryText}
        </p>
      </div>

      {/* Bottom Box Footer: Slug Code Box + Big Multi-Color LAUNCH TOOL Button */}
      <div className="pt-3.5 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap">
        <div className="min-w-0 flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#090A0A] px-3 py-2 text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
          <span className="truncate">/{tool.slug}</span>
          {!isActive && (
            <span className="text-amber-600 dark:text-amber-400 font-semibold shrink-0">
              · {t('common.maintenance')}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate(permalink)}
          aria-label={tool.name}
          className={`${theme.btnClass} inline-flex items-center justify-center gap-1.5 rounded-xl px-4 sm:px-5 py-2.5 min-h-[42px] text-xs sm:text-[13px] tracking-wide uppercase whitespace-nowrap shrink-0 cursor-pointer`}
        >
          <span>{t('common.launchTool')}</span>
          <ArrowRight className="w-4 h-4 rtl:rotate-180" />
        </button>
      </div>
    </article>
  );
};
