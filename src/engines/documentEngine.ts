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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

async function extractPptxText(buffer: ArrayBuffer): Promise<{ slideCount: number; slides: string[]; combinedText: string }> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('Invalid PPTX archive: no ppt/slides/slide*.xml slides found.');
  }

  const slides: string[] = [];
  for (let idx = 0; idx < slidePaths.length; idx++) {
    const xml = await zip.file(slidePaths[idx])!.async('string');
    const paras: string[] = [];
    const pMatches = xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g);
    for (const pm of pMatches) {
      const runs = [...pm[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXmlEntities(m[1]));
      const line = runs.join('').trim();
      if (line) paras.push(line);
    }
    slides.push(`Slide ${idx + 1}\n${paras.join('\n') || '(Empty slide)'}`);
  }

  return {
    slideCount: slides.length,
    slides,
    combinedText: slides.join('\n\n---\n\n'),
  };
}

async function createPptxFromPages(pages: string[], title = 'Converted Presentation'): Promise<Uint8Array> {
  const cleanPages = pages.length > 0 ? pages : ['Converted document content'];
  const zip = new JSZip();

  const slideContentTypes = cleanPages
    .map(
      (_, i) =>
        `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join('\n  ');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideContentTypes}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  const presRels = [
    `<Relationship Id="rIdMaster1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    ...cleanPages.map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    ),
  ].join('\n  ');

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${presRels}
</Relationships>`
  );

  const sldIdLst = cleanPages
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`)
    .join('');

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdMaster1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdLst}</p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );

  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`
  );

  zip.file(
    'ppt/theme/theme1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme">
  <a:themeElements>
    <a:clrScheme name="Office">
      <a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2>
      <a:accent1><a:srgbClr val="FF2E93"/></a:accent1><a:accent2><a:srgbClr val="FFE600"/></a:accent2>
      <a:accent3><a:srgbClr val="00E0FF"/></a:accent3><a:accent4><a:srgbClr val="54FF5B"/></a:accent4>
      <a:accent5><a:srgbClr val="A855F7"/></a:accent5><a:accent6><a:srgbClr val="FF5E3A"/></a:accent6>
      <a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  for (let i = 0; i < cleanPages.length; i++) {
    const pageText = (cleanPages[i] || `Slide ${i + 1} – ${title}`).slice(0, 6000);
    const lines = pageText.split(/\r?\n/).filter(Boolean);
    const bodyLines = lines.length > 0 ? lines : [`Slide ${i + 1}`];
    const paragraphsXml = [
      `<a:p><a:r><a:rPr lang="en-US" sz="2200" b="1"/><a:t>${escapeXml(`${title} — Slide ${i + 1}`)}</a:t></a:r></a:p>`,
      ...bodyLines.map(
        (line) => `<a:p><a:r><a:rPr lang="en-US" sz="1500"/><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
      ),
    ].join('\n            ');

    zip.file(
      `ppt/slides/_rels/slide${i + 1}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`
    );

    zip.file(
      `ppt/slides/slide${i + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="ContentBox"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="685800" y="548640"/><a:ext cx="10820400" cy="5760720"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square"/>
          <a:lstStyle/>
          ${paragraphsXml}
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`
    );
  }

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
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

  let sourcePages: string[] | null = null;

  if (srcExt === 'pdf') {
    const pages = await extractPdfText(await file.arrayBuffer(), onProgress);
    sourcePages = pages;
    plainText = pages.join('\n\n');
    htmlContent = `<!doctype html><html><head><meta charset="utf-8"><title>${baseName}</title></head><body>\n${pages
      .map((p, idx) => `<section data-page="${idx + 1}"><p>${p.replace(/</g, '&lt;')}</p></section>`)
      .join('\n')}\n</body></html>\n`;
    structuredData = pages.map((text, idx) => ({ page: idx + 1, text }));
  } else if (srcExt === 'pptx') {
    const { slides, combinedText } = await extractPptxText(await file.arrayBuffer());
    sourcePages = slides;
    plainText = combinedText;
    htmlContent = `<!doctype html><html><head><meta charset="utf-8"><title>${baseName}</title></head><body>\n${slides
      .map((s, idx) => `<section data-slide="${idx + 1}"><p>${s.replace(/</g, '&lt;')}</p></section>`)
      .join('\n')}\n</body></html>\n`;
    structuredData = slides.map((text, idx) => ({ slide: idx + 1, text }));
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

  if (targetFormat === 'pptx') {
    const slideTexts =
      sourcePages && sourcePages.length > 0
        ? sourcePages
        : plainText
            .split(/\n{2,}/)
            .map((s) => s.trim())
            .filter(Boolean);
    const pptxBytes = await createPptxFromPages(slideTexts, baseName);
    const blob = createSafeBlob(
      pptxBytes,
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    );
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.pptx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Generated ${Math.max(1, slideTexts.length)}-slide PPTX (${blob.size} bytes).\n\n${plainText.slice(0, 2000)}`,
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
