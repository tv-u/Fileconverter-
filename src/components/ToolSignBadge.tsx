import React from 'react';
import type { ToolRecord } from '../registry/schema';

interface ToolSignBadgeProps {
  tool: ToolRecord;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

const ICON_COLOR_MAP: Record<string, { bg: string; border: string; accent: string }> = {
  document: { bg: 'from-[#FF2E93]/20 to-[#EF4444]/15', border: 'border-[#FF2E93]/40', accent: '#FF2E93' },
  image: { bg: 'from-[#7C3AED]/20 to-[#00E0FF]/15', border: 'border-[#00E0FF]/40', accent: '#00E0FF' },
  data: { bg: 'from-[#10B981]/20 to-[#FFE600]/15', border: 'border-[#54FF5B]/40', accent: '#54FF5B' },
  subtitle: { bg: 'from-[#A855F7]/20 to-[#FF2E93]/15', border: 'border-[#A855F7]/40', accent: '#C084FC' },
  archive: { bg: 'from-[#F97316]/20 to-[#FFE600]/15', border: 'border-[#FF7A59]/40', accent: '#FF7A59' },
  ebook: { bg: 'from-[#0EA5E9]/20 to-[#A855F7]/15', border: 'border-[#38BDF8]/40', accent: '#38BDF8' },
  font: { bg: 'from-[#FFE600]/20 to-[#FF2E93]/15', border: 'border-[#FFE600]/40', accent: '#FFE600' },
  audio: { bg: 'from-[#14B8A6]/20 to-[#00E0FF]/15', border: 'border-[#2DD4BF]/40', accent: '#2DD4BF' },
  video: { bg: 'from-[#EC4899]/20 to-[#F97316]/15', border: 'border-[#FF5EB0]/40', accent: '#FF5EB0' },
};

function PairTileSvg({
  fromLabel,
  fromColor,
  toLabel,
  toColor,
  toIsImage,
  fromIsImage,
}: {
  fromLabel: string;
  fromColor: string;
  toLabel: string;
  toColor: string;
  toIsImage?: boolean;
  fromIsImage?: boolean;
}) {
  return (
    <svg viewBox="0 0 44 44" className="w-full h-full p-1" aria-hidden="true">
      {/* Top-left source badge */}
      <rect x="3" y="4" width="18" height="18" rx="4" fill={fromColor} />
      {fromIsImage ? (
        <g fill="#FFFFFF">
          <circle cx="9" cy="10" r="2" />
          <path d="M5.5 19l4.2-4.8 2.8 3 2.5-2.2 3.5 4z" />
        </g>
      ) : (
        <text
          x="12"
          y="16"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={fromLabel.length > 2 ? '6.5' : '9'}
          fontWeight="800"
          fontFamily="monospace"
        >
          {fromLabel}
        </text>
      )}
      {/* Bottom-right destination badge */}
      <rect x="22" y="21" width="19" height="19" rx="4.5" fill={toColor} stroke="#090A0A" strokeWidth="1.2" />
      {toIsImage ? (
        <g fill="#FFFFFF">
          <circle cx="28" cy="27" r="2" />
          <path d="M24.5 36.5l4.2-4.8 2.8 3 2.5-2.2 3.8 4z" />
        </g>
      ) : (
        <text
          x="31.5"
          y="33.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={toLabel.length > 2 ? '6.5' : '9.5'}
          fontWeight="800"
          fontFamily="monospace"
        >
          {toLabel}
        </text>
      )}
      {/* Swap arrow */}
      <path d="M25 8h7v6" stroke="#FFE600" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M32 8l-5 5" stroke="#FFE600" strokeWidth="2.1" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function renderPdfSuiteSign(slug: string): React.ReactNode {
  switch (slug) {
    case 'compress-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#FF4D97] to-[#FF2E93] flex items-center justify-center shadow-inner">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <path d="M9 5h12l6 6v20H9V5z" fill="#FFFFFF" fillOpacity="0.95" />
            <path d="M21 5v6h6" fill="#FFD1E6" />
            <path d="M12 16l4 4m0 0h-3m3 0v-3M24 26l-4-4m0 0h3m-3 0v3" stroke="#FF2E93" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
    case 'pdf-to-docx':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="PDF" fromColor="#EF4444" toLabel="W" toColor="#2563EB" />
        </div>
      );
    case 'merge-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#FBBF24] to-[#F59E0B] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="7" y="9" width="14" height="19" rx="2.5" fill="#FEF3C7" />
            <rect x="14" y="6" width="15" height="21" rx="2.5" fill="#FFFFFF" stroke="#D97706" strokeWidth="1.3" />
            <path d="M18 14h7M18 18h7M18 22h5" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      );
    case 'pdf-to-pptx':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="PDF" fromColor="#EF4444" toLabel="P" toColor="#EA580C" />
        </div>
      );
    case 'pdf-to-xlsx':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="PDF" fromColor="#EF4444" toLabel="X" toColor="#16A34A" />
        </div>
      );
    case 'docx-to-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="W" fromColor="#2563EB" toLabel="PDF" toColor="#EF4444" />
        </div>
      );
    case 'pptx-to-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="P" fromColor="#EA580C" toLabel="PDF" toColor="#EF4444" />
        </div>
      );
    case 'xlsx-to-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="X" fromColor="#16A34A" toLabel="PDF" toColor="#EF4444" />
        </div>
      );
    case 'edit-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#FB923C] to-[#F97316] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="6" y="10" width="19" height="15" rx="2.5" fill="#FFFFFF" />
            <text x="15.5" y="21" textAnchor="middle" fill="#EA580C" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">
              AB
            </text>
            <path d="M27 7v22M24 7h6M24 29h6" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" />
          </svg>
        </div>
      );
    case 'images-to-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="IMG" fromColor="#7C3AED" toLabel="PDF" toColor="#EF4444" fromIsImage />
        </div>
      );
    case 'pdf-to-jpg':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="PDF" fromColor="#EF4444" toLabel="JPG" toColor="#7C3AED" toIsImage />
        </div>
      );
    case 'pdf-to-png':
      return (
        <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-[#191B1F] border border-white/10">
          <PairTileSvg fromLabel="PDF" fromColor="#EF4444" toLabel="PNG" toColor="#9333EA" toIsImage />
        </div>
      );
    case 'split-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#FB923C] to-[#EA580C] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="6" y="8" width="11" height="20" rx="2" fill="#FFFFFF" />
            <rect x="19" y="8" width="11" height="20" rx="2" fill="#FFFFFF" />
            <path d="M13 18h-4m0 0l2-2m-2 2l2 2M23 18h4m0 0l-2-2m2 2l-2 2" stroke="#EA580C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
    case 'sign-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <path d="M18 8l6 6-10 10-7 1 1-7L18 8z" fill="#FFFFFF" />
            <path d="M7 29c4-3 7 1 11-2s6 2 11-1" stroke="#FFE600" strokeWidth="2.3" strokeLinecap="round" />
          </svg>
        </div>
      );
    case 'rotate-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#818CF8] to-[#6366F1] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="11" y="13" width="15" height="17" rx="2" fill="#FFFFFF" />
            <path d="M9 17A9 9 0 0 1 25 10l-3 2" stroke="#FFE600" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
    case 'extract-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <path d="M9 7h11l5 5v17H9V7z" fill="#FFFFFF" />
            <circle cx="23" cy="24" r="6" fill="#FFE600" />
            <path d="M21 26l4-4m0 0h-3m3 0v3" stroke="#1E1B4B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
    case 'freehand-drawing-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#22C55E] to-[#15803D] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <path d="M7 24c4-9 8-12 10-7s-4 10 1 11 8-6 11-11" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M25 8l4 4-6 6-4-4 6-6z" fill="#FFE600" />
          </svg>
        </div>
      );
    case 'add-shapes-arrows-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#EC4899] to-[#DB2777] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="7" y="8" width="10" height="10" rx="2" stroke="#FFFFFF" strokeWidth="2.2" />
            <circle cx="24" cy="13" r="4.5" stroke="#FFE600" strokeWidth="2.2" />
            <path d="M21 28V19m0 0l-3.5 3.5M21 19l3.5 3.5" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
    case 'add-images-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="6" y="8" width="24" height="20" rx="3.5" fill="#FFFFFF" />
            <circle cx="13" cy="14" r="2.6" fill="#F59E0B" />
            <path d="M8 25l6-7 4 4 4-3 6 6H8z" fill="#0284C7" />
          </svg>
        </div>
      );
    case 'protect-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#FACC15] to-[#CA8A04] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="8" y="6" width="20" height="24" rx="3" fill="#FFFFFF" />
            <rect x="13" y="17" width="10" height="8" rx="1.8" fill="#1E293B" />
            <path d="M15 17v-2.5a3 3 0 0 1 6 0V17" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="21" r="1.2" fill="#FFE600" />
          </svg>
        </div>
      );
    case 'official-forms-pdf':
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1E40AF] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none" aria-hidden="true">
            <rect x="8" y="5" width="20" height="26" rx="2.8" fill="#FFFFFF" />
            <path d="M12 11h12M12 16h12M12 21h7" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
            <circle cx="24" cy="24" r="4" fill="#FFE600" />
            <path d="M22.5 24l1.2 1.2 2.2-2.2" stroke="#1E3A8A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
    default:
      return null;
  }
}

function renderGenericCategorySign(tool: ToolRecord): React.ReactNode {
  const src = (tool.input_formats[0] || 'in').slice(0, 3).toUpperCase();
  const dst = (tool.output_formats[0] || 'out').slice(0, 3).toUpperCase();
  const style = ICON_COLOR_MAP[tool.category] || ICON_COLOR_MAP.document;

  return (
    <div
      className={`w-full h-full rounded-xl bg-gradient-to-br ${style.bg} border ${style.border} flex items-center justify-center p-1`}
      title={`${src} → ${dst}`}
    >
      <svg viewBox="0 0 36 36" className="w-full h-full" aria-hidden="true">
        <rect x="2.5" y="4" width="16" height="13" rx="3" fill={style.accent} />
        <text x="10.5" y="13" textAnchor="middle" fill="#090A0A" fontSize="6.5" fontWeight="800" fontFamily="monospace">
          {src}
        </text>
        <rect x="17.5" y="19" width="16" height="13" rx="3" fill="#090A0A" stroke={style.accent} strokeWidth="1.5" />
        <text x="25.5" y="28" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="800" fontFamily="monospace">
          {dst}
        </text>
        <path d="M22 7h7v6" stroke="#FFE600" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </div>
  );
}

export const ToolSignBadge: React.FC<ToolSignBadgeProps> = ({ tool, size = 'md' }) => {
  const bespoke = renderPdfSuiteSign(tool.slug);
  return (
    <div className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden shadow-sm select-none`}>
      {bespoke || renderGenericCategorySign(tool)}
    </div>
  );
};
