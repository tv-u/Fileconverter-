import { Document, Packer, Paragraph, TextRun } from 'docx';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseInputToStructuredData, serializeStructuredData } from './dataEngine';
import { canvasToTargetBlob } from './imageEngine';
import { createSafeBlob, type ConversionResult, type ConversionSettings, type EngineContext } from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

function stripRtf(rtf: string): string {
  return rtf
    .replace(/\{\*?\\[^{}]+;\}/g, '')
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\'[0-9a-fA-F]{2}/g, ' ')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .trim();
}

function toRtf(text: string): string {
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\par\n');
  return `{\\rtf1\\ansi\\deff0\n{\\fonttbl{\\f0 Helvetica;}}\n\\fs24\n${escaped}\n}`;
}

function markdownToPlain(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const lines: string[] = [];
  doc.body.childNodes.forEach((node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      const txt = node.textContent?.trim();
      if (txt) lines.push(txt);
      return;
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const text = el.textContent?.trim() || '';
    if (!text) return;
    if (tag === 'h1') lines.push(`# ${text}\n`);
    else if (tag === 'h2') lines.push(`## ${text}\n`);
    else if (tag === 'h3') lines.push(`### ${text}\n`);
    else if (tag === 'li') lines.push(`- ${text}`);
    else if (tag === 'pre' || tag === 'code') lines.push(`\`\`\`\n${text}\n\`\`\`\n`);
    else lines.push(`${text}\n`);
  });
  return lines.join('\n').trim() || doc.body.textContent?.trim() || '';
}

function markdownToHtml(md: string): string {
  const escaped = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = escaped
    .replace(/^### (.*)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .split(/\n{2,}/)
    .map((b) => (b.startsWith('<h') ? b : `<p>${b.replace(/\n/g, '<br/>')}</p>`))
    .join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Converted Document</title></head><body>\n${body}\n</body></html>\n`;
}

function textToLatex(text: string): string {
  const escaped = text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/\n{2,}/g, '\n\n');
  return `\\documentclass{article}\n\\usepackage[utf8]{inputenc}\n\\begin{document}\n${escaped}\n\\end{document}\n`;
}

function latexToText(tex: string): string {
  return tex
    .replace(/\\begin\{document\}[\s\S]*?(?=\\section|\\chapter|[A-Za-z0-9])/, '')
    .replace(/\\end\{document\}/g, '')
    .replace(/\\(section|subsection|title|textbf|textit|emph)\{([^}]*)\}/g, '$2')
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?(?:\{[^}]*\})?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function textToVcf(text: string): string {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const cards = lines.map((line) => {
    const parts = line.split(/[,;\t]/).map((p) => p.trim());
    const name = parts[0] || 'Contact';
    const email = parts.find((p) => p.includes('@')) || '';
    const tel = parts.find((p) => /\+?\d[\d\s-]{5,}/.test(p)) || '';
    return [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${name}`,
      tel ? `TEL:${tel}` : '',
      email ? `EMAIL:${email}` : '',
      'END:VCARD',
    ]
      .filter(Boolean)
      .join('\n');
  });
  return cards.join('\n') + '\n';
}

function textToIcs(text: string): string {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const events = lines.map(
    (line, idx) =>
      `BEGIN:VEVENT\nUID:event-${idx + 1}@gooconvertfile\nDTSTAMP:${now}\nDTSTART:${now}\nSUMMARY:${line.slice(0, 120)}\nEND:VEVENT`
  );
  return `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//GOO CONVERT FILE//EN\n${events.join('\n')}\nEND:VCALENDAR\n`;
}

async function extractPdfText(buffer: ArrayBuffer, onProgress: EngineContext['onProgress']): Promise<string[]> {
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    pages.push(pageText);
    onProgress({
      stage: 'parsing',
      percent: Math.round((i / pdf.numPages) * 100),
      detail: `Reading PDF page ${i} of ${pdf.numPages}`,
    });
  }
  return pages;
}

async function createPdfFromText(text: string, settings: ConversionSettings): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const size = settings.fontSize || 11;
  const pageSize: [number, number] = settings.pageSize === 'Letter' ? [612, 792] : [595.28, 841.89];
  const margin = 48;
  const maxWidth = pageSize[0] - margin * 2;
  const lineHeight = size * 1.45;

  // Sanitize non-WinAnsi characters safely so pdf-lib Helvetica never throws
  const safeText = text.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
  const rawLines = safeText.split(/\r?\n/);
  const wrappedLines: string[] = [];

  for (const rawLine of rawLines) {
    if (!rawLine.trim()) {
      wrappedLines.push('');
      continue;
    }
    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) wrappedLines.push(current);
        current = word;
      }
    }
    if (current) wrappedLines.push(current);
  }

  let page = pdfDoc.addPage(pageSize);
  let y = pageSize[1] - margin;
  for (const line of wrappedLines) {
    if (y < margin + lineHeight) {
      page = pdfDoc.addPage(pageSize);
      y = pageSize[1] - margin;
    }
    if (line) {
      page.drawText(line, { x: margin, y, size, font, color: rgb(0.08, 0.1, 0.14) });
    }
    y -= lineHeight;
  }

  return pdfDoc.save();
}

async function createDocxFromText(text: string): Promise<Blob> {
  const paragraphs = text.split(/\r?\n/).map(
    (line) =>
      new Paragraph({
        children: [new TextRun({ text: line, size: 22 })],
      })
  );
  const doc = new Document({
    sections: [{ children: paragraphs.length > 0 ? paragraphs : [new Paragraph('')] }],
  });
  return Packer.toBlob(doc);
}

export async function runPdfToImageEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  onProgress({ stage: 'reading', indeterminate: true, detail: 'Loading PDF pages...' });
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const scale = settings.scale || 1.75;
  const quality = settings.quality ?? 0.92;

  // Render first page (or stitch multi-page up to 10 pages vertically for clean single-file download)
  const pageCount = Math.min(pdf.numPages, 10);
  const canvases: HTMLCanvasElement[] = [];

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    canvases.push(canvas);
    onProgress({
      stage: 'transforming',
      percent: Math.round((p / pageCount) * 100),
      detail: `Rendering page ${p} of ${pageCount}`,
    });
  }

  const baseName = file.name.replace(/\.[^.]+$/, '');
  if (canvases.length === 1) {
    const { blob, mime } = await canvasToTargetBlob(canvases[0], targetFormat, quality);
    onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });
    return {
      blob,
      filename: `${baseName}.${targetFormat}`,
      mimeType: mime,
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'image',
      previewUrl: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : undefined,
    };
  }

  // Multi-page PDF -> stitch pages or pack into ZIP? Single image download matches expected extension!
  // Let's stitch vertically for clean single-file output matching the tool's target extension (e.g. .jpg/.png)
  const totalWidth = Math.max(...canvases.map((c) => c.width));
  const totalHeight = canvases.reduce((sum, c) => sum + c.height, 0);
  const merged = document.createElement('canvas');
  merged.width = totalWidth;
  merged.height = totalHeight;
  const mCtx = merged.getContext('2d')!;
  mCtx.fillStyle = '#FFFFFF';
  mCtx.fillRect(0, 0, totalWidth, totalHeight);
  let yOff = 0;
  for (const c of canvases) {
    mCtx.drawImage(c, 0, yOff);
    yOff += c.height;
  }

  const { blob, mime } = await canvasToTargetBlob(merged, targetFormat, quality);
  onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });
  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType: mime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'image',
    previewUrl: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : undefined,
  };
}

export async function runDocumentEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  const srcExt = file.name.split('.').pop()?.toLowerCase() || 'txt';
  const baseName = file.name.replace(/\.[^.]+$/, '');

  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: `Reading ${srcExt.toUpperCase()} document...` });

  // 1. Extract canonical text & structured representation from source document
  let plainText = '';
  let htmlContent = '';
  let structuredData: unknown = null;

  if (srcExt === 'pdf') {
    const pages = await extractPdfText(await file.arrayBuffer(), onProgress);
    plainText = pages.join('\n\n');
    htmlContent = `<!doctype html><html><head><meta charset="utf-8"><title>${baseName}</title></head><body>\n${pages
      .map((p, idx) => `<section data-page="${idx + 1}"><p>${p.replace(/</g, '&lt;')}</p></section>`)
      .join('\n')}\n</body></html>\n`;
    structuredData = pages.map((text, idx) => ({ page: idx + 1, text }));
  } else if (srcExt === 'docx') {
    const buf = await file.arrayBuffer();
    const resHtml = await mammoth.convertToHtml({ arrayBuffer: buf });
    const resRaw = await mammoth.extractRawText({ arrayBuffer: buf });
    htmlContent = resHtml.value;
    plainText = resRaw.value;
  } else if (srcExt === 'odt') {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const contentXml = await zip.file('content.xml')?.async('string');
    if (!contentXml) throw new Error('Invalid ODT document: missing content.xml');
    const doc = new DOMParser().parseFromString(contentXml, 'application/xml');
    const paras = Array.from(doc.getElementsByTagNameNS('*', 'p')).map((p) => p.textContent || '');
    plainText = paras.join('\n');
    htmlContent = `<!doctype html><html><head><meta charset="utf-8"></head><body>${paras
      .map((p) => `<p>${p}</p>`)
      .join('\n')}</body></html>`;
  } else if (['xlsx', 'xls', 'ods', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml'].includes(srcExt)) {
    structuredData = await parseInputToStructuredData(file, srcExt);
    if (['csv', 'tsv', 'json', 'xml', 'yaml', 'xlsx', 'xls', 'ods', 'html', 'md'].includes(targetFormat)) {
      const { bytes, mime, isBinary } = serializeStructuredData(structuredData, targetFormat, settings);
      const blob = createSafeBlob(bytes, mime);
      onProgress({ stage: 'completed', percent: 100 });
      return {
        blob,
        filename: `${baseName}.${targetFormat}`,
        mimeType: mime,
        originalSize: file.size,
        outputSize: blob.size,
        elapsedMs: Math.round(performance.now() - start),
        previewType: 'text',
        previewText: !isBinary && typeof bytes === 'string' ? bytes.slice(0, 4000) : `Generated ${targetFormat.toUpperCase()} (${blob.size} bytes)`,
      };
    }
    plainText = typeof structuredData === 'string' ? structuredData : JSON.stringify(structuredData, null, 2);
  } else {
    const raw = await file.text();
    if (srcExt === 'rtf') plainText = stripRtf(raw);
    else if (srcExt === 'html' || srcExt === 'htm') {
      htmlContent = raw;
      const doc = new DOMParser().parseFromString(raw, 'text/html');
      plainText = doc.body?.textContent?.trim() || raw;
    } else if (srcExt === 'md' || srcExt === 'markdown') {
      plainText = markdownToPlain(raw);
      htmlContent = markdownToHtml(raw);
    } else if (srcExt === 'latex' || srcExt === 'tex') {
      plainText = latexToText(raw);
    } else {
      plainText = raw;
    }
  }

  onProgress({ stage: 'transforming', indeterminate: true, detail: `Generating ${targetFormat.toUpperCase()} document...` });

  // 2. Encode to target document format
  if (targetFormat === 'pdf') {
    const pdfBytes = await createPdfFromText(plainText || ' ', settings);
    const blob = createSafeBlob(pdfBytes, 'application/pdf');
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.pdf`,
      mimeType: 'application/pdf',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `PDF created (${blob.size} bytes).\n\n${plainText.slice(0, 2000)}`,
    };
  }

  if (targetFormat === 'docx') {
    const blob = await createDocxFromText(plainText);
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: plainText.slice(0, 3500),
    };
  }

  if (['csv', 'tsv', 'json', 'xml', 'yaml', 'xlsx', 'xls', 'ods'].includes(targetFormat)) {
    const data =
      structuredData ??
      plainText
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line, i) => ({ line: i + 1, content: line }));
    const { bytes, mime, isBinary } = serializeStructuredData(data, targetFormat, settings);
    const blob = createSafeBlob(bytes, mime);
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.${targetFormat}`,
      mimeType: mime,
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: !isBinary && typeof bytes === 'string' ? bytes.slice(0, 4000) : `Generated ${targetFormat.toUpperCase()} (${blob.size} bytes)`,
    };
  }

  let outString = plainText;
  let outMime = 'text/plain;charset=utf-8';
  if (targetFormat === 'html') {
    outString = htmlContent || markdownToHtml(plainText);
    outMime = 'text/html;charset=utf-8';
  } else if (targetFormat === 'md' || targetFormat === 'markdown') {
    outString = htmlContent ? htmlToMarkdown(htmlContent) : plainText;
    outMime = 'text/markdown;charset=utf-8';
  } else if (targetFormat === 'rtf') {
    outString = toRtf(plainText);
    outMime = 'application/rtf';
  } else if (targetFormat === 'latex' || targetFormat === 'tex') {
    outString = textToLatex(plainText);
    outMime = 'application/x-tex';
  } else if (targetFormat === 'vcf') {
    outString = textToVcf(plainText);
    outMime = 'text/vcard';
  } else if (targetFormat === 'ics') {
    outString = textToIcs(plainText);
    outMime = 'text/calendar';
  }

  const blob = new Blob([outString], { type: outMime });
  onProgress({ stage: 'completed', percent: 100 });
  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType: outMime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'text',
    previewText: outString.slice(0, 4000),
  };
}
