import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eraser,
  Eye,
  EyeOff,
  FileCheck2,
  ImagePlus,
  Layers,
  Lock,
  PenTool,
  Plus,
  RotateCw,
  Scissors,
  Shapes,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { PdfFormFieldMeta } from '../engines/pdfSuiteEngine';
import type { ConversionSettings, PdfAnnotationShape } from '../engines/types';
import type { ToolRecord } from '../registry/schema';

interface PdfStudioControlsProps {
  tool: ToolRecord;
  lang: string;
  settings: ConversionSettings;
  setSettings: React.Dispatch<React.SetStateAction<ConversionSettings>>;
  detectedPageCount: number | null;
  acroFormFields: PdfFormFieldMeta[];
  queuedFiles: { id: string; file: File }[];
  onMoveQueueFile?: (index: number, delta: -1 | 1) => void;
  onRemoveQueueFile?: (id: string) => void;
}

export const PdfStudioControls: React.FC<PdfStudioControlsProps> = ({
  tool,
  lang,
  settings,
  setSettings,
  detectedPageCount,
  acroFormFields,
  queuedFiles,
  onMoveQueueFile,
  onRemoveQueueFile,
}) => {
  const isHi = lang === 'hi';
  const slug = tool.slug;

  const [showPassword, setShowPassword] = useState(false);

  // Interactive Signature / Freehand Canvas
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingActiveRef = useRef(false);
  const [inkColor, setInkColor] = useState(slug === 'freehand-drawing-pdf' ? '#22C55E' : '#1D4ED8');
  const [brushSize, setBrushSize] = useState(slug === 'freehand-drawing-pdf' ? 4 : 3);

  // Shape / Text Annotation Builder
  const [annKind, setAnnKind] = useState<PdfAnnotationShape['kind']>(
    slug === 'edit-pdf' ? 'text' : 'arrow'
  );
  const [annText, setAnnText] = useState('Approved / Verified');
  const [annColor, setAnnColor] = useState('#FF2E93');
  const [annPage, setAnnPage] = useState(1);
  const [annXPct, setAnnXPct] = useState(12);
  const [annYPct, setAnnYPct] = useState(16);

  useEffect(() => {
    setInkColor(slug === 'freehand-drawing-pdf' ? '#22C55E' : '#1D4ED8');
    setBrushSize(slug === 'freehand-drawing-pdf' ? 4 : 3);
    setAnnKind(slug === 'edit-pdf' ? 'text' : 'arrow');
  }, [slug]);

  if (tool.engine !== 'pdf-suite') return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const exportCanvasToSettings = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    if (slug === 'sign-pdf') {
      setSettings((s) => ({ ...s, signatureDataUrl: dataUrl }));
    } else if (slug === 'freehand-drawing-pdf') {
      setSettings((s) => ({ ...s, drawingDataUrl: dataUrl }));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingActiveRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingActiveRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawingActiveRef.current) return;
    drawingActiveRef.current = false;
    exportCanvasToSettings();
  };

  const clearDrawingCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    if (slug === 'sign-pdf') setSettings((s) => ({ ...s, signatureDataUrl: undefined }));
    if (slug === 'freehand-drawing-pdf') setSettings((s) => ({ ...s, drawingDataUrl: undefined }));
  };

  const addAnnotation = () => {
    const next: PdfAnnotationShape = {
      kind: annKind,
      page: Math.max(1, annPage),
      xPct: annXPct / 100,
      yPct: annYPct / 100,
      wPct: annKind === 'text' ? 0.35 : 0.24,
      hPct: annKind === 'text' ? 0.06 : 0.09,
      color: annColor,
      strokeWidth: 3,
      text: annKind === 'text' ? annText : undefined,
      fontSize: 15,
    };
    setSettings((s) => ({ ...s, annotations: [...(s.annotations || []), next] }));
  };

  const removeAnnotation = (index: number) => {
    setSettings((s) => ({
      ...s,
      annotations: (s.annotations || []).filter((_, i) => i !== index),
    }));
  };

  return (
    <div className="rounded-2xl border border-[#FF2E93]/30 bg-gradient-to-br from-[#FF2E93]/[0.05] via-transparent to-[#FFE600]/[0.05] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#FF2E93] dark:text-[#FFE600]">
          <Sliders className="w-4 h-4" />
          <span>{isHi ? `${tool.name} स्टूडियो नियंत्रण` : `${tool.name} Studio Controls`}</span>
        </div>
        {detectedPageCount !== null && (
          <span className="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#090A0A] px-2.5 py-1 text-xs font-mono font-bold text-cyan-600 dark:text-[#00E0FF] tabular-nums">
            {detectedPageCount} {isHi ? 'पेज पहचाने गए' : detectedPageCount === 1 ? 'page detected' : 'pages detected'}
          </span>
        )}
      </div>

      {/* 1. COMPRESS PDF */}
      {slug === 'compress-pdf' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(
            [
              {
                id: 'structural',
                title: isHi ? 'लॉसलेस ऑब्जेक्ट क्लीनअप' : 'Lossless Structural',
                desc: isHi ? 'मूल पिक्सेल गुणवत्ता सुरक्षित, ऑब्जेक्ट स्ट्रीम संपीड़न' : 'Preserves 100% vector text & fonts cleanly',
              },
              {
                id: 'balanced',
                title: isHi ? 'संतुलित (अनुशंसित)' : 'Balanced (Recommended)',
                desc: isHi ? 'अधिकतम आकार कमी + साफ़ 120 DPI रेंडरिंग' : 'Smart compression with crisp 72% JPEG streams',
              },
              {
                id: 'extreme',
                title: isHi ? 'अधिकतम संपीड़न' : 'Maximum Compression',
                desc: isHi ? 'ईमेल व सरकारी पोर्टल (<200KB) के लिए छोटा आकार' : 'Smallest possible PDF size for portal uploads',
              },
            ] as const
          ).map((mode) => {
            const active = (settings.pdfCompressionMode || 'balanced') === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setSettings((s) => ({ ...s, pdfCompressionMode: mode.id }))}
                className={`text-start rounded-xl border p-3 cursor-pointer transition-all ${
                  active
                    ? 'border-[#FF2E93] bg-[#FF2E93]/10 dark:bg-[#FF2E93]/15'
                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] hover:border-[#FFE600]/60'
                }`}
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">{mode.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-[#9E9E9E] mt-1">{mode.desc}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* 2. MERGE PDFs / IMAGES TO PDF ORDERING */}
      {(slug === 'merge-pdf' || slug === 'images-to-pdf') && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#9E9E9E]">
            <Layers className="w-4 h-4 text-[#FFE600]" />
            <span>
              {isHi
                ? 'नीचे एकाधिक फ़ाइलें जोड़ें — सभी फ़ाइलें आपके चुने हुए क्रम में एक ही PDF में जुड़ जाएँगी।'
                : 'Add multiple files below — all queued files will combine in order into a single output PDF.'}
            </span>
          </div>
          {queuedFiles.length > 0 && (
            <div className="space-y-1.5">
              {queuedFiles.map((q, idx) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-2 text-xs"
                >
                  <span className="font-mono font-bold text-[#FF2E93] dark:text-[#FFE600] w-6">#{idx + 1}</span>
                  <span className="flex-1 truncate text-slate-800 dark:text-slate-200 font-medium">{q.file.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {onMoveQueueFile && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveQueueFile(idx, -1)}
                          aria-label="Move up"
                          className="p-1 rounded border border-slate-200 dark:border-white/10 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === queuedFiles.length - 1}
                          onClick={() => onMoveQueueFile(idx, 1)}
                          aria-label="Move down"
                          className="p-1 rounded border border-slate-200 dark:border-white/10 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {onRemoveQueueFile && (
                      <button
                        type="button"
                        onClick={() => onRemoveQueueFile(q.id)}
                        aria-label="Remove file"
                        className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. SPLIT / EXTRACT PDF */}
      {(slug === 'split-pdf' || slug === 'extract-pdf') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {slug === 'split-pdf' && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-[#9E9E9E] flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-[#FF7A59]" />
                {isHi ? 'स्प्लिट मोड चुनें' : 'Split Mode'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, splitMode: 'range' }))}
                  className={`rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                    (settings.splitMode || 'range') === 'range'
                      ? 'btn-coral'
                      : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isHi ? 'पेज रेंज PDF' : 'Custom Range PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, splitMode: 'all-zip' }))}
                  className={`rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                    settings.splitMode === 'all-zip'
                      ? 'btn-pink-yellow'
                      : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isHi ? 'हर पेज अलग (ZIP)' : 'All Pages (ZIP)'}
                </button>
              </div>
            </div>
          )}

          {(slug === 'extract-pdf' || (settings.splitMode || 'range') === 'range') && (
            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                {isHi ? 'पेज रेंज (जैसे: 1-2, 4)' : 'Page Range (e.g. 1-2, 4)'}
              </span>
              <input
                type="text"
                value={settings.pageRange || ''}
                onChange={(e) => setSettings((s) => ({ ...s, pageRange: e.target.value }))}
                placeholder={detectedPageCount && detectedPageCount > 1 ? `1-${detectedPageCount}` : '1'}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-white"
              />
            </label>
          )}
        </div>
      )}

      {/* 4. ROTATE PDF */}
      {slug === 'rotate-pdf' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-[#9E9E9E] flex items-center gap-1.5">
              <RotateCw className="w-3.5 h-3.5 text-indigo-500" />
              {isHi ? 'रोटेशन कोण' : 'Rotation Angle'}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {([90, 180, 270] as const).map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, rotationDegrees: deg }))}
                  className={`rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                    (settings.rotationDegrees || 90) === deg
                      ? 'btn-violet'
                      : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-[#9E9E9E]">
              {isHi ? 'लक्ष्य पेज (खाली छोड़ें = सभी पेज)' : 'Target Pages (leave empty = all pages)'}
            </span>
            <input
              type="text"
              value={settings.pageRange || ''}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  pageRange: e.target.value,
                  rotatePagesMode: e.target.value.trim() ? 'range' : 'all',
                }))
              }
              placeholder={isHi ? 'सभी पेज या जैसे 1,3' : 'All pages, or e.g. 1,3'}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>
        </div>
      )}

      {/* 5. PROTECT PDF */}
      {slug === 'protect-pdf' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5 text-xs">
            <span className="text-slate-700 dark:text-[#FFE600] font-bold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              {isHi ? 'PDF खोलने का पासवर्ड (अनिवार्य)' : 'Open PDF Password (Required)'}
            </span>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={settings.password || ''}
                onChange={(e) => setSettings((s) => ({ ...s, password: e.target.value }))}
                placeholder={isHi ? 'मजबूत पासवर्ड लिखें...' : 'Enter open password...'}
                className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#090A0A] px-3.5 py-2.5 pe-10 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
                className="absolute inset-y-0 end-2 flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
              {isHi ? 'ओनर पासवर्ड (वैकल्पिक)' : 'Owner Permission Password (Optional)'}
            </span>
            <input
              type={showPassword ? 'text' : 'password'}
              value={settings.ownerPassword || ''}
              onChange={(e) => setSettings((s) => ({ ...s, ownerPassword: e.target.value }))}
              placeholder={isHi ? 'ओनर पासवर्ड (डिफ़ॉल्ट समान)' : 'Defaults to open password'}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </label>
        </div>
      )}

      {/* 6. SIGN PDF OR FREEHAND DRAWING */}
      {(slug === 'sign-pdf' || slug === 'freehand-drawing-pdf') && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
              <PenTool className="w-4 h-4 text-[#00E0FF]" />
              <span>
                {slug === 'sign-pdf'
                  ? isHi
                    ? 'नीचे माउस या टच से अपना डिजिटल हस्ताक्षर बनाएँ'
                    : 'Draw your digital signature below (mouse or touch)'
                  : isHi
                  ? 'नीचे फ्रीहैंड पेन स्केच बनाएँ — यह PDF पेज पर जुड़ जाएगा'
                  : 'Sketch freehand lines below to overlay onto your PDF page'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {(['#1D4ED8', '#22C55E', '#FF2E93', '#111827'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setInkColor(col)}
                  aria-label={`Select ink color ${col}`}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    inkColor === col ? 'border-[#FFE600] scale-110' : 'border-white/30'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
              <button
                type="button"
                onClick={clearDrawingCanvas}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#090A0A] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{isHi ? 'साफ़ करें' : 'Clear'}</span>
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={640}
            height={170}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-36 sm:h-44 rounded-xl border border-slate-300 dark:border-white/20 bg-white touch-none cursor-crosshair"
          />

          {slug === 'sign-pdf' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                  {isHi ? 'हस्ताक्षरकर्ता का नाम (टेक्स्ट बैज के लिए)' : 'Signer Name (optional text stamp)'}
                </span>
                <input
                  type="text"
                  value={settings.author || ''}
                  onChange={(e) => setSettings((s) => ({ ...s, author: e.target.value }))}
                  placeholder="e.g. A. Sharma"
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                  {isHi ? 'पेज संख्या' : 'Target Page Number'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={detectedPageCount || 999}
                  value={settings.overlayPage || 1}
                  onChange={(e) => setSettings((s) => ({ ...s, overlayPage: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* 7. EDIT PDF & ADD SHAPES / ARROWS */}
      {(slug === 'edit-pdf' || slug === 'add-shapes-arrows-pdf') && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
            <label className="block space-y-1 text-xs">
              <span className="text-slate-600 dark:text-[#9E9E9E] font-medium flex items-center gap-1">
                <Shapes className="w-3.5 h-3.5" />
                {isHi ? 'तत्व प्रकार' : 'Element'}
              </span>
              <select
                value={annKind}
                onChange={(e) => setAnnKind(e.target.value as PdfAnnotationShape['kind'])}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="text">{isHi ? 'टेक्स्ट बॉक्स' : 'Text Label'}</option>
                <option value="arrow">{isHi ? 'तीर (Arrow)' : 'Vector Arrow'}</option>
                <option value="rect">{isHi ? 'आयत (Rectangle)' : 'Rectangle Box'}</option>
                <option value="circle">{isHi ? 'वृत्त (Circle)' : 'Circle / Oval'}</option>
                <option value="line">{isHi ? 'रेखा (Line)' : 'Straight Line'}</option>
              </select>
            </label>

            {annKind === 'text' && (
              <label className="block space-y-1 text-xs col-span-2 sm:col-span-2">
                <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                  {isHi ? 'जोड़ने वाला टेक्स्ट' : 'Overlay Text'}
                </span>
                <input
                  type="text"
                  value={annText}
                  onChange={(e) => setAnnText(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                />
              </label>
            )}

            <label className="block space-y-1 text-xs">
              <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">{isHi ? 'रंग' : 'Color'}</span>
              <input
                type="color"
                value={annColor}
                onChange={(e) => setAnnColor(e.target.value)}
                className="block h-9 w-full rounded-lg border border-slate-200 dark:border-white/10 bg-transparent cursor-pointer"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">{isHi ? 'पेज #' : 'Page #'}</span>
              <input
                type="number"
                min={1}
                value={annPage}
                onChange={(e) => setAnnPage(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              />
            </label>

            <button
              type="button"
              onClick={addAnnotation}
              className="btn-pink inline-flex items-center justify-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer h-9"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isHi ? 'जोड़ें' : 'Add Element'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-500 dark:text-[#9E9E9E]">X Position: {annXPct}%</span>
              <input
                type="range"
                min={5}
                max={80}
                value={annXPct}
                onChange={(e) => setAnnXPct(Number(e.target.value))}
                className="w-full accent-[#FF2E93]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500 dark:text-[#9E9E9E]">Y Position: {annYPct}%</span>
              <input
                type="range"
                min={5}
                max={90}
                value={annYPct}
                onChange={(e) => setAnnYPct(Number(e.target.value))}
                className="w-full accent-[#FFE600]"
              />
            </label>
          </div>

          {(settings.annotations || []).length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {(settings.annotations || []).map((ann, idx) => (
                <span
                  key={`${ann.kind}-${idx}`}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#090A0A] px-2.5 py-1 text-xs"
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ann.color }} />
                  <span className="font-mono font-bold uppercase">{ann.kind}</span>
                  {ann.text && <span className="truncate max-w-[120px]">"{ann.text}"</span>}
                  <button
                    type="button"
                    onClick={() => removeAnnotation(idx)}
                    aria-label="Remove element"
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8. ADD IMAGES TO PDF */}
      {slug === 'add-images-pdf' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <label className="block space-y-1 text-xs sm:col-span-2">
            <span className="text-slate-600 dark:text-[#9E9E9E] font-medium flex items-center gap-1.5">
              <ImagePlus className="w-3.5 h-3.5 text-sky-500" />
              {isHi ? 'ओवरले इमेज चुनें (PNG, JPG, WEBP)' : 'Overlay Image File (PNG, JPG, WEBP)'}
            </span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              onChange={(e) => {
                const imgFile = e.target.files?.[0] || null;
                setSettings((s) => ({ ...s, overlayImageFile: imgFile }));
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
              {isHi ? 'चौड़ाई' : 'Width'}: {Math.round((settings.overlayWidthPct ?? 0.35) * 100)}%
            </span>
            <input
              type="range"
              min={10}
              max={85}
              value={Math.round((settings.overlayWidthPct ?? 0.35) * 100)}
              onChange={(e) => setSettings((s) => ({ ...s, overlayWidthPct: Number(e.target.value) / 100 }))}
              className="w-full accent-[#00E0FF]"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">{isHi ? 'पेज #' : 'Target Page'}</span>
            <input
              type="number"
              min={1}
              value={settings.overlayPage || 1}
              onChange={(e) => setSettings((s) => ({ ...s, overlayPage: Math.max(1, Number(e.target.value) || 1) }))}
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </label>
        </div>
      )}

      {/* 9. OFFICIAL FORMS PDF */}
      {slug === 'official-forms-pdf' && (
        <div className="space-y-4">
          {acroFormFields.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] p-3.5">
              <div className="text-xs font-bold text-[#00E0FF] flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4" />
                <span>{isHi ? 'PDF में पाए गए भरने योग्य फ़ॉर्म फ़ील्ड' : 'Detected Fillable AcroForm Fields'}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {acroFormFields.map((field) => (
                  <label key={field.name} className="block text-xs space-y-1">
                    <span className="font-mono text-slate-600 dark:text-[#9E9E9E]">{field.name}</span>
                    {field.type === 'checkbox' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="checkbox"
                          checked={Boolean(settings.formFieldValues?.[field.name] ?? field.value)}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              formFieldValues: { ...(s.formFieldValues || {}), [field.name]: e.target.checked },
                            }))
                          }
                          className="accent-[#FF2E93]"
                        />
                        <span className="text-slate-800 dark:text-slate-200">{isHi ? 'सही चिह्नित करें' : 'Checked'}</span>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={String(settings.formFieldValues?.[field.name] ?? field.value ?? '')}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            formFieldValues: { ...(s.formFieldValues || {}), [field.name]: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121314] px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    )}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                {isHi ? 'आधिकारिक फ़ॉर्म टेम्पलेट' : 'Official Form Sheet Template'}
              </span>
              <select
                value={settings.officialFormTemplate || 'job-application'}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    officialFormTemplate: e.target.value as ConversionSettings['officialFormTemplate'],
                  }))
                }
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="job-application">{isHi ? 'नौकरी आवेदन पत्र' : 'Official Job Application'}</option>
                <option value="tax-invoice">{isHi ? 'टैक्स व इनवॉइस घोषणा' : 'Tax & Service Invoice'}</option>
                <option value="leave-request">{isHi ? 'अवकाश आवेदन पत्र' : 'Official Leave Request'}</option>
                <option value="consent-declaration">{isHi ? 'सहमति व स्व-घोषणा पत्र' : 'Signed Consent Declaration'}</option>
                <option value="none">{isHi ? 'केवल अपलोड PDF फ़ील्ड' : 'Uploaded PDF Fields Only'}</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                {isHi ? 'आवेदक / संस्था का नाम' : 'Full Name / Applicant'}
              </span>
              <input
                type="text"
                value={settings.officialFormData?.fullName || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    officialFormData: { ...(s.officialFormData || {}), fullName: e.target.value },
                  }))
                }
                placeholder="John Doe"
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-slate-600 dark:text-[#9E9E9E] font-medium">
                {isHi ? 'ईमेल / संपर्क' : 'Email / Contact'}
              </span>
              <input
                type="email"
                value={settings.officialFormData?.email || ''}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    officialFormData: { ...(s.officialFormData || {}), email: e.target.value },
                  }))
                }
                placeholder="applicant@example.com"
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090A0A] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
