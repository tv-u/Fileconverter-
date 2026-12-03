import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  createSafeBlob,
  type ConversionResult,
  type EngineContext,
  type PdfAnnotationShape,
} from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface PdfFormFieldMeta {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown';
  value: string | boolean;
  options?: string[];
}

export interface PdfInspectionResult {
  pageCount: number;
  formFields: PdfFormFieldMeta[];
}

export async function inspectPdfFile(file: File): Promise<PdfInspectionResult> {
  const bytes = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pageCount = pdfDoc.getPageCount();
  const formFields: PdfFormFieldMeta[] = [];

  try {
    const form = pdfDoc.getForm();
    for (const field of form.getFields()) {
      const name = field.getName();
      const ctorName = field.constructor?.name || '';
      if (ctorName.includes('CheckBox')) {
        let checked = false;
        try {
          checked = form.getCheckBox(name).isChecked();
        } catch {
          checked = false;
        }
        formFields.push({ name, type: 'checkbox', value: checked });
      } else if (ctorName.includes('Dropdown')) {
        let val = '';
        let options: string[] = [];
        try {
          const dd = form.getDropdown(name);
          options = dd.getOptions();
          val = dd.getSelected()[0] || options[0] || '';
        } catch {
          val = '';
        }
        formFields.push({ name, type: 'dropdown', value: val, options });
      } else {
        let textVal = '';
        try {
          textVal = form.getTextField(name).getText() || '';
        } catch {
          textVal = '';
        }
        formFields.push({ name, type: 'text', value: textVal });
      }
    }
  } catch {
    // Document may not contain interactive AcroForm dictionary
  }

  return { pageCount, formFields };
}

export function parsePageRanges(rangeStr: string | undefined, maxPages: number, fallbackAll = false): number[] {
  const cleaned = (rangeStr || '').trim();
  if (!cleaned) {
    if (fallbackAll) {
      return Array.from({ length: maxPages }, (_, i) => i);
    }
    return [0];
  }

  const chosen: number[] = [];
  const seen = new Set<number>();
  const parts = cleaned.split(/[,;\s]+/).filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, parseInt(rangeMatch[1], 10));
      const end = Math.min(maxPages, parseInt(rangeMatch[2], 10));
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        const idx = p - 1;
        if (idx >= 0 && idx < maxPages && !seen.has(idx)) {
          seen.add(idx);
          chosen.push(idx);
        }
      }
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part, 10);
      const idx = p - 1;
      if (idx >= 0 && idx < maxPages && !seen.has(idx)) {
        seen.add(idx);
        chosen.push(idx);
      }
    }
  }

  if (chosen.length === 0) {
    throw new Error(`Invalid page selection "${cleaned}". Enter page numbers between 1 and ${maxPages} (e.g. 1-2 or 1,3).`);
  }
  return chosen;
}

function sanitizePdfText(str: string): string {
  return str.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function hexToRgbColor(hex: string) {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return rgb(r || 0, g || 0, b || 0);
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return rgb(isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b);
  }
  return rgb(0.95, 0.18, 0.57);
}

function decodeDataUrlBytes(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

async function normalizeImageBytesForPdf(file: File): Promise<{ kind: 'png' | 'jpg'; bytes: Uint8Array }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { kind: 'png', bytes };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { kind: 'jpg', bytes };
  }

  if (typeof document === 'undefined') {
    throw new Error(`Unsupported raw image encoding in headless mode for ${file.name}; please use PNG or JPG.`);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to decode image ${file.name}`));
      el.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width || 800;
    canvas.height = img.naturalHeight || img.height || 600;
    const ctx2d = canvas.getContext('2d')!;
    ctx2d.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG from image'))), 'image/png');
    });
    return { kind: 'png', bytes: new Uint8Array(await pngBlob.arrayBuffer()) };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawAnnotationOnPage(
  page: ReturnType<PDFDocument['getPage']>,
  ann: PdfAnnotationShape,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>
) {
  const { width, height } = page.getSize();
  const color = hexToRgbColor(ann.color || '#FF2E93');
  const strokeWidth = ann.strokeWidth || 2.5;
  const x = Math.max(0, Math.min(1, ann.xPct)) * width;
  const yTop = Math.max(0, Math.min(1, ann.yPct)) * height;
  const w = Math.max(0.02, ann.wPct ?? 0.24) * width;
  const h = Math.max(0.02, ann.hPct ?? 0.08) * height;
  const yPdf = height - yTop;

  if (ann.kind === 'rect') {
    page.drawRectangle({
      x,
      y: Math.max(4, yPdf - h),
      width: w,
      height: h,
      borderColor: color,
      borderWidth: strokeWidth,
    });
  } else if (ann.kind === 'circle') {
    page.drawEllipse({
      x: x + w / 2,
      y: yPdf - h / 2,
      xScale: w / 2,
      yScale: h / 2,
      borderColor: color,
      borderWidth: strokeWidth,
    });
  } else if (ann.kind === 'line' || ann.kind === 'arrow') {
    const startX = x;
    const startY = yPdf;
    const endX = Math.min(width - 8, x + w);
    const endY = Math.max(8, yPdf - (ann.kind === 'line' ? 0 : h * 0.25));
    page.drawLine({
      start: { x: startX, y: startY },
      end: { x: endX, y: endY },
      thickness: strokeWidth,
      color,
    });
    if (ann.kind === 'arrow') {
      const angle = Math.atan2(endY - startY, endX - startX);
      const headLen = 12;
      page.drawLine({
        start: { x: endX, y: endY },
        end: {
          x: endX - headLen * Math.cos(angle - Math.PI / 6),
          y: endY - headLen * Math.sin(angle - Math.PI / 6),
        },
        thickness: strokeWidth,
        color,
      });
      page.drawLine({
        start: { x: endX, y: endY },
        end: {
          x: endX - headLen * Math.cos(angle + Math.PI / 6),
          y: endY - headLen * Math.sin(angle + Math.PI / 6),
        },
        thickness: strokeWidth,
        color,
      });
    }
  } else if (ann.kind === 'text' && ann.text) {
    page.drawText(sanitizePdfText(ann.text), {
      x,
      y: Math.max(12, yPdf - (ann.fontSize || 14)),
      size: ann.fontSize || 14,
      font,
      color,
    });
  }
}

export async function runPdfSuiteEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { tool, file, settings, onProgress } = ctx;
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'document';
  const slug = tool.slug;

  onProgress({ stage: 'reading', indeterminate: true, detail: `Loading ${file.name} for ${tool.name}...` });

  // 1. IMAGES TO PDF (Supports single or multi-image batch)
  if (slug === 'images-to-pdf') {
    const imageFiles = [file, ...(settings.extraFiles || [])];
    const pdfDoc = await PDFDocument.create();
    const pageDimensions: [number, number] = settings.pageSize === 'Letter' ? [612, 792] : [595.28, 841.89];

    for (let i = 0; i < imageFiles.length; i++) {
      const imgFile = imageFiles[i];
      onProgress({
        stage: 'transforming',
        percent: Math.round(((i + 0.5) / imageFiles.length) * 100),
        detail: `Embedding image ${i + 1} of ${imageFiles.length}: ${imgFile.name}`,
      });
      const norm = await normalizeImageBytesForPdf(imgFile);
      const embedded = norm.kind === 'png' ? await pdfDoc.embedPng(norm.bytes) : await pdfDoc.embedJpg(norm.bytes);
      const page = pdfDoc.addPage(pageDimensions);
      const margin = 28;
      const maxW = pageDimensions[0] - margin * 2;
      const maxH = pageDimensions[1] - margin * 2;
      const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      page.drawImage(embedded, {
        x: (pageDimensions[0] - drawW) / 2,
        y: (pageDimensions[1] - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    const outBytes = await pdfDoc.save({ useObjectStreams: true });
    const blob = createSafeBlob(outBytes, 'application/pdf');
    return {
      blob,
      filename: `${baseName}.pdf`,
      mimeType: 'application/pdf',
      originalSize: imageFiles.reduce((s, f) => s + f.size, 0),
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Created ${imageFiles.length}-page PDF (${blob.size} bytes) from images.`,
    };
  }

  // 2. MERGE PDFs
  if (slug === 'merge-pdf') {
    const pdfFiles = [file, ...(settings.extraFiles || [])];
    const mergedDoc = await PDFDocument.create();
    let totalInputSize = 0;

    for (let i = 0; i < pdfFiles.length; i++) {
      const srcFile = pdfFiles[i];
      totalInputSize += srcFile.size;
      onProgress({
        stage: 'transforming',
        percent: Math.round(((i + 0.5) / pdfFiles.length) * 100),
        detail: `Merging ${srcFile.name} (${i + 1}/${pdfFiles.length})...`,
      });
      const srcBytes = await srcFile.arrayBuffer();
      const srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
      const copied = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices());
      copied.forEach((p) => mergedDoc.addPage(p));
    }

    const outBytes = await mergedDoc.save({ useObjectStreams: true });
    const blob = createSafeBlob(outBytes, 'application/pdf');
    return {
      blob,
      filename: `${baseName}-merged.pdf`,
      mimeType: 'application/pdf',
      originalSize: totalInputSize,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Merged ${pdfFiles.length} PDF files into ${mergedDoc.getPageCount()} total pages (${blob.size} bytes).`,
    };
  }

  // Load single source PDF for remaining operations
  const rawBuffer = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(rawBuffer, { ignoreEncryption: true });
  const totalPages = pdfDoc.getPageCount();

  // 3. COMPRESS PDF
  if (slug === 'compress-pdf') {
    const mode = settings.pdfCompressionMode || 'balanced';
    onProgress({ stage: 'transforming', indeterminate: true, detail: `Optimizing PDF (${mode} mode)...` });

    // Strip redundant info fields & compress object streams
    pdfDoc.setProducer('GOO CONVERT FILE');
    pdfDoc.setCreator('GOO CONVERT FILE');
    const structuralBytes = await pdfDoc.save({ useObjectStreams: true, addDefaultPage: false });
    let bestBytes = structuralBytes;
    let strategyNote = 'Object stream & metadata compaction';

    if ((mode === 'balanced' || mode === 'extreme') && typeof document !== 'undefined') {
      try {
        const pdf = await pdfjsLib.getDocument({ data: rawBuffer.slice(0) }).promise;
        const scale = mode === 'extreme' ? 0.9 : 1.25;
        const quality = mode === 'extreme' ? 0.45 : 0.72;
        const reencodedDoc = await PDFDocument.create();

        for (let p = 1; p <= pdf.numPages; p++) {
          onProgress({
            stage: 'encoding',
            percent: Math.round((p / pdf.numPages) * 100),
            detail: `Re-compressing page ${p} of ${pdf.numPages}...`,
          });
          const page = await pdf.getPage(p);
          const origViewport = page.getViewport({ scale: 1 });
          const renderViewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(renderViewport.width);
          canvas.height = Math.round(renderViewport.height);
          const ctx2d = canvas.getContext('2d')!;
          ctx2d.fillStyle = '#FFFFFF';
          ctx2d.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx2d, viewport: renderViewport, canvas }).promise;
          const jpgBlob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encode failed'))), 'image/jpeg', quality);
          });
          const embeddedJpg = await reencodedDoc.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
          const outPage = reencodedDoc.addPage([origViewport.width, origViewport.height]);
          outPage.drawImage(embeddedJpg, { x: 0, y: 0, width: origViewport.width, height: origViewport.height });
        }

        const rasterBytes = await reencodedDoc.save({ useObjectStreams: true });
        if (rasterBytes.length < structuralBytes.length) {
          bestBytes = rasterBytes;
          strategyNote = `Lossy JPEG (${Math.round(quality * 100)}% quality) + Object stream compaction`;
        }
      } catch {
        // Keep structural compressed bytes safely if canvas rendering unavailable
      }
    }

    const blob = createSafeBlob(bestBytes, 'application/pdf');
    const ratio = file.size > 0 ? Math.max(0, Math.round((1 - blob.size / file.size) * 100)) : 0;
    return {
      blob,
      filename: `${baseName}-compressed.pdf`,
      mimeType: 'application/pdf',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Compressed ${totalPages}-page PDF via ${strategyNote}.\nOriginal: ${file.size} bytes -> Output: ${blob.size} bytes (${ratio}% reduction).`,
    };
  }

  // 4. SPLIT PDF
  if (slug === 'split-pdf') {
    if (settings.splitMode === 'all-zip') {
      const zip = new JSZip();
      for (let i = 0; i < totalPages; i++) {
        onProgress({
          stage: 'transforming',
          percent: Math.round(((i + 1) / totalPages) * 100),
          detail: `Splitting page ${i + 1} of ${totalPages}...`,
        });
        const single = await PDFDocument.create();
        const [copied] = await single.copyPages(pdfDoc, [i]);
        single.addPage(copied);
        zip.file(`${baseName}-page-${i + 1}.pdf`, await single.save({ useObjectStreams: true }));
      }
      const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
      const blob = createSafeBlob(zipBytes, 'application/zip');
      return {
        blob,
        filename: `${baseName}-split-pages.zip`,
        mimeType: 'application/zip',
        originalSize: file.size,
        outputSize: blob.size,
        elapsedMs: Math.round(performance.now() - start),
        previewType: 'text',
        previewText: `Split all ${totalPages} pages into individual PDF files inside ${baseName}-split-pages.zip.`,
      };
    }

    const indices = parsePageRanges(settings.pageRange, totalPages, false);
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(pdfDoc, indices);
    copied.forEach((p) => outDoc.addPage(p));
    const outBytes = await outDoc.save({ useObjectStreams: true });
    const blob = createSafeBlob(outBytes, 'application/pdf');
    return {
      blob,
      filename: `${baseName}-split.pdf`,
      mimeType: 'application/pdf',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Split ${indices.length} page(s) (1-indexed: ${indices.map((i) => i + 1).join(', ')}) into ${baseName}-split.pdf.`,
    };
  }

  // 5. EXTRACT PDF PAGES
  if (slug === 'extract-pdf') {
    const indices = parsePageRanges(settings.pageRange, totalPages, false);
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(pdfDoc, indices);
    copied.forEach((p) => outDoc.addPage(p));
    const outBytes = await outDoc.save({ useObjectStreams: true });
    const blob = createSafeBlob(outBytes, 'application/pdf');
    return {
      blob,
      filename: `${baseName}-extracted.pdf`,
      mimeType: 'application/pdf',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Extracted ${indices.length} page(s): ${indices.map((i) => i + 1).join(', ')} into a standalone PDF.`,
    };
  }

  // 6. ROTATE PDF
  if (slug === 'rotate-pdf') {
    const rotDeg = settings.rotationDegrees ?? 90;
    const indices =
      settings.rotatePagesMode === 'range' && settings.pageRange
        ? parsePageRanges(settings.pageRange, totalPages, true)
        : Array.from({ length: totalPages }, (_, i) => i);

    for (const idx of indices) {
      const page = pdfDoc.getPage(idx);
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + rotDeg) % 360));
    }

    const outBytes = await pdfDoc.save({ useObjectStreams: true });
    const blob = createSafeBlob(outBytes, 'application/pdf');
    return {
      blob,
      filename: `${baseName}-rotated-${rotDeg}.pdf`,
      mimeType: 'application/pdf',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Rotated ${indices.length} page(s) by ${rotDeg}° clockwise.`,
    };
  }

  // 7. PROTECT PDF (Real RC4-128 /Encrypt Password Protection)
  if (slug === 'protect-pdf') {
    const userPwd = (settings.password || '').trim();
    if (!userPwd) {
      throw new Error('Please enter a password in Settings before encrypting this PDF.');
    }
    onProgress({ stage: 'encoding', indeterminate: true, detail: 'Applying RC4-128 PDF password encryption...' });

    // Normalize without object streams so the lite encryptor guarantees clean XRef encryption
    const cleanBytes = await pdfDoc.save({ useObjectStreams: false });
    const encryptedBytes = await encryptPDF(
      cleanBytes,
      userPwd,
      (settings.ownerPassword || userPwd).trim()
    );
    const blob = createSafeBlob(encryptedBytes, 'application/pdf');
    return {
      blob,
      filename: `${baseName}-protected.pdf`,
      mimeType: 'application/pdf',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Encrypted ${totalPages}-page PDF with password protection (/Encrypt Standard Security Handler).`,
    };
  }

  // 8. OFFICIAL FORMS PDF (Fill existing AcroForm fields or append Official Form Sheet)
  if (slug === 'official-forms-pdf') {
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    let filledCount = 0;

    if (settings.formFieldValues && Object.keys(settings.formFieldValues).length > 0) {
      try {
        const form = pdfDoc.getForm();
        for (const [fieldName, val] of Object.entries(settings.formFieldValues)) {
          try {
            if (typeof val === 'boolean') {
              const cb = form.getCheckBox(fieldName);
              if (val) cb.check();
              else cb.uncheck();
              filledCount++;
            } else {
              try {
                form.getTextField(fieldName).setText(sanitizePdfText(String(val)));
                filledCount++;
              } catch {
                form.getDropdown(fieldName).select(String(val));
                filledCount++;
              }
            }
          } catch {
            // Skip mismatched field
          }
        }
      } catch {
        // No AcroForm dictionary; render structured official form block below
      }
    }

    const template = settings.officialFormTemplate && settings.officialFormTemplate !== 'none'
      ? settings.officialFormTemplate
      : filledCount === 0
      ? 'job-application'
      : 'none';

    if (template !== 'none') {
      const formPage = pdfDoc.addPage([595.28, 841.89]);
      const data = settings.officialFormData || {};
      const titleMap: Record<string, string> = {
        'job-application': 'OFFICIAL EMPLOYMENT APPLICATION FORM',
        'tax-invoice': 'OFFICIAL TAX & SERVICE INVOICE DECLARATION',
        'leave-request': 'OFFICIAL LEAVE & ATTENDANCE REQUEST FORM',
        'consent-declaration': 'OFFICIAL SIGNED CONSENT & VERIFICATION FORM',
      };

      formPage.drawRectangle({
        x: 36,
        y: 745,
        width: 523,
        height: 58,
        color: rgb(0.06, 0.08, 0.12),
      });
      formPage.drawText(titleMap[template] || 'OFFICIAL FORM DOCUMENT', {
        x: 52,
        y: 768,
        size: 14,
        font: boldFont,
        color: rgb(1, 0.9, 0),
      });

      const entries: [string, string][] = [
        ['Applicant / Entity Name', data.fullName || 'Verified Applicant'],
        ['Email / Contact', data.email || 'applicant@example.com'],
        ['Reference / ID Number', data.referenceId || `GCF-${Date.now().toString().slice(-6)}`],
        ['Organization / Department', data.organization || 'General Operations'],
        ['Submission Date', data.date || new Date().toISOString().slice(0, 10)],
        ['Declaration / Remarks', data.notes || 'Certified completed digitally via GOO CONVERT FILE.'],
      ];

      let y = 700;
      for (const [label, value] of entries) {
        formPage.drawText(sanitizePdfText(label), {
          x: 42,
          y,
          size: 10,
          font: boldFont,
          color: rgb(0.25, 0.28, 0.35),
        });
        formPage.drawRectangle({
          x: 42,
          y: y - 26,
          width: 511,
          height: 22,
          borderColor: rgb(0.8, 0.83, 0.88),
          borderWidth: 1,
        });
        formPage.drawText(sanitizePdfText(value), {
          x: 50,
          y: y - 19,
          size: 11,
          font,
          color: rgb(0.08, 0.1, 0.14),
        });
        y -= 58;
        filledCount++;
      }
    }

    const outBytes = await pdfDoc.save({ useObjectStreams: true });
    const blob = createSafeBlob(outBytes, 'application/pdf');
    return {
      blob,
      filename: `${baseName}-official-form.pdf`,
      mimeType: 'application/pdf',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Official form PDF generated (${filledCount} field entries applied across ${pdfDoc.getPageCount()} pages).`,
    };
  }

  // 9. INTERACTIVE PDF STUDIO: sign-pdf, freehand-drawing-pdf, add-shapes-arrows-pdf, edit-pdf, add-images-pdf
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const targetPageIndex = Math.max(
    0,
    Math.min(totalPages - 1, (settings.overlayPage ?? (slug === 'sign-pdf' ? totalPages : 1)) - 1)
  );
  const targetPage = pdfDoc.getPage(targetPageIndex);
  const { width: pageW, height: pageH } = targetPage.getSize();
  let appliedEdits = 0;

  if (settings.signatureDataUrl) {
    const decoded = decodeDataUrlBytes(settings.signatureDataUrl);
    if (decoded) {
      const img = decoded.mime.includes('jpeg')
        ? await pdfDoc.embedJpg(decoded.bytes)
        : await pdfDoc.embedPng(decoded.bytes);
      const drawW = pageW * Math.max(0.1, Math.min(0.8, settings.overlayWidthPct ?? 0.28));
      const drawH = (img.height / img.width) * drawW;
      const x = pageW * (settings.overlayXPct ?? 0.62);
      const yTop = pageH * (settings.overlayYPct ?? 0.8);
      targetPage.drawImage(img, { x, y: Math.max(12, pageH - yTop - drawH), width: drawW, height: drawH });
      appliedEdits++;
    }
  } else if (slug === 'sign-pdf' && (!settings.annotations || settings.annotations.length === 0)) {
    const signerLabel = settings.author?.trim() || 'Digitally Signed';
    targetPage.drawRectangle({
      x: pageW * 0.6,
      y: 36,
      width: 190,
      height: 44,
      borderColor: rgb(0.15, 0.39, 0.92),
      borderWidth: 1.5,
    });
    targetPage.drawText(sanitizePdfText(signerLabel), {
      x: pageW * 0.62,
      y: 54,
      size: 13,
      font,
      color: rgb(0.15, 0.39, 0.92),
    });
    appliedEdits++;
  }

  if (settings.drawingDataUrl) {
    const decoded = decodeDataUrlBytes(settings.drawingDataUrl);
    if (decoded) {
      const img = await pdfDoc.embedPng(decoded.bytes);
      targetPage.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });
      appliedEdits++;
    }
  }

  if (settings.overlayImageFile) {
    const norm = await normalizeImageBytesForPdf(settings.overlayImageFile);
    const embedded = norm.kind === 'png' ? await pdfDoc.embedPng(norm.bytes) : await pdfDoc.embedJpg(norm.bytes);
    const drawW = pageW * Math.max(0.1, Math.min(0.9, settings.overlayWidthPct ?? 0.35));
    const drawH = (embedded.height / embedded.width) * drawW;
    const x = pageW * (settings.overlayXPct ?? 0.15);
    const yTop = pageH * (settings.overlayYPct ?? 0.2);
    targetPage.drawImage(embedded, { x, y: Math.max(12, pageH - yTop - drawH), width: drawW, height: drawH });
    appliedEdits++;
  }

  if (settings.annotations && settings.annotations.length > 0) {
    for (const ann of settings.annotations) {
      const idx = Math.max(0, Math.min(totalPages - 1, (ann.page || 1) - 1));
      drawAnnotationOnPage(pdfDoc.getPage(idx), ann, font);
      appliedEdits++;
    }
  }

  // Fallback edit stamp if user clicked Convert directly without adding extra overlay items
  if (appliedEdits === 0 && (slug === 'edit-pdf' || slug === 'add-shapes-arrows-pdf' || slug === 'freehand-drawing-pdf')) {
    const fallbackAnn: PdfAnnotationShape =
      slug === 'add-shapes-arrows-pdf'
        ? { kind: 'arrow', page: 1, xPct: 0.1, yPct: 0.12, wPct: 0.25, hPct: 0.08, color: '#FF2E93', strokeWidth: 3 }
        : {
            kind: 'text',
            page: 1,
            xPct: 0.08,
            yPct: 0.08,
            color: '#0F172A',
            fontSize: 12,
            text: settings.title?.trim() || 'Annotated via GOO CONVERT FILE',
          };
    drawAnnotationOnPage(targetPage, fallbackAnn, font);
    appliedEdits++;
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  const blob = createSafeBlob(outBytes, 'application/pdf');
  return {
    blob,
    filename: `${baseName}-edited.pdf`,
    mimeType: 'application/pdf',
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'text',
    previewText: `Saved ${totalPages}-page PDF with ${appliedEdits} applied edit/overlay element(s).`,
  };
}
