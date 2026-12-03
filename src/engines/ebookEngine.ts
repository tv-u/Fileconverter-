import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createSafeBlob, type ConversionResult, type EngineContext } from './types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEpubBlob(title: string, author: string, chaptersHtml: string[]): Promise<Blob> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n  <rootfiles>\n    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>\n  </rootfiles>\n</container>`
  );

  const manifestItems = chaptersHtml
    .map((_, idx) => `    <item id="ch${idx + 1}" href="chapter_${idx + 1}.xhtml" media-type="application/xhtml+xml"/>`)
    .join('\n');
  const spineRefs = chaptersHtml
    .map((_, idx) => `    <itemref idref="ch${idx + 1}"/>`)
    .join('\n');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">\n  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n    <dc:identifier id="uid">urn:uuid:${crypto.randomUUID()}</dc:identifier>\n    <dc:title>${escapeXml(title)}</dc:title>\n    <dc:creator>${escapeXml(author)}</dc:creator>\n    <dc:language>en</dc:language>\n  </metadata>\n  <manifest>\n${manifestItems}\n  </manifest>\n  <spine>\n${spineRefs}\n  </spine>\n</package>`
  );

  chaptersHtml.forEach((html, idx) => {
    zip.file(
      `OEBPS/chapter_${idx + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escapeXml(title)}</title></head><body>\n${html}\n</body></html>`
    );
  });

  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}

export async function runEbookEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  const srcExt = file.name.split('.').pop()?.toLowerCase() || 'epub';
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const title = settings.title || baseName;
  const author = settings.author || 'GOO CONVERT FILE';

  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: `Reading ${srcExt.toUpperCase()} eBook...` });

  let plainText = '';
  let htmlBody = '';

  if (srcExt === 'epub' || srcExt === 'htmlz' || srcExt === 'txtz') {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const textChunks: string[] = [];
    const htmlChunks: string[] = [];
    const files = Object.keys(zip.files).sort();
    for (const name of files) {
      if (zip.files[name].dir) continue;
      if (/\.(xhtml|html|htm)$/i.test(name)) {
        const raw = await zip.files[name].async('string');
        const doc = new DOMParser().parseFromString(raw, 'text/html');
        const bodyTxt = doc.body?.textContent?.trim();
        if (bodyTxt) textChunks.push(bodyTxt);
        htmlChunks.push(doc.body?.innerHTML || raw);
      } else if (/\.txt$/i.test(name)) {
        const raw = await zip.files[name].async('string');
        textChunks.push(raw);
        htmlChunks.push(`<pre>${escapeXml(raw)}</pre>`);
      }
    }
    plainText = textChunks.join('\n\n');
    htmlBody = htmlChunks.join('\n<hr/>\n');
  } else if (srcExt === 'fb2') {
    const xml = await file.text();
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const paras = Array.from(doc.getElementsByTagName('p')).map((p) => p.textContent?.trim() || '').filter(Boolean);
    plainText = paras.join('\n\n');
    htmlBody = paras.map((p) => `<p>${escapeXml(p)}</p>`).join('\n');
  } else if (srcExt === 'cbz') {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const imageFiles = Object.keys(zip.files)
      .filter((n) => !zip.files[n].dir && /\.(png|jpe?g|webp|gif)$/i.test(n))
      .sort();
    if (targetFormat === 'pdf') {
      const pdfDoc = await PDFDocument.create();
      for (const imgName of imageFiles.slice(0, 80)) {
        const imgBytes = await zip.files[imgName].async('uint8array');
        const lower = imgName.toLowerCase();
        const embedded = lower.endsWith('.png')
          ? await pdfDoc.embedPng(imgBytes)
          : await pdfDoc.embedJpg(imgBytes);
        const page = pdfDoc.addPage([embedded.width, embedded.height]);
        page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
      }
      const pdfBytes = await pdfDoc.save();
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
        previewText: `Converted ${imageFiles.length} CBZ comic pages into PDF.`,
      };
    }
    plainText = imageFiles.map((n, i) => `Page ${i + 1}: ${n}`).join('\n');
    htmlBody = imageFiles.map((n) => `<p>${escapeXml(n)}</p>`).join('\n');
  } else {
    plainText = await file.text();
    htmlBody = plainText
      .split(/\n{2,}/)
      .map((p) => `<p>${escapeXml(p)}</p>`)
      .join('\n');
  }

  onProgress({ stage: 'encoding', indeterminate: true, detail: `Building ${targetFormat.toUpperCase()} package...` });

  if (targetFormat === 'epub') {
    const blob = await buildEpubBlob(title, author, [htmlBody || `<p>${escapeXml(plainText)}</p>`]);
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.epub`,
      mimeType: 'application/epub+zip',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: plainText.slice(0, 3000),
    };
  }

  if (targetFormat === 'fb2') {
    const paras = (plainText || 'Empty book')
      .split(/\n{2,}/)
      .map((p) => `      <p>${escapeXml(p)}</p>`)
      .join('\n');
    const fb2 = `<?xml version="1.0" encoding="utf-8"?>\n<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0">\n  <description><title-info><book-title>${escapeXml(title)}</book-title></title-info></description>\n  <body>\n    <section>\n${paras}\n    </section>\n  </body>\n</FictionBook>\n`;
    const blob = new Blob([fb2], { type: 'application/xml;charset=utf-8' });
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.fb2`,
      mimeType: 'application/xml;charset=utf-8',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: fb2.slice(0, 3500),
    };
  }

  if (targetFormat === 'htmlz' || targetFormat === 'txtz') {
    const zip = new JSZip();
    if (targetFormat === 'htmlz') {
      zip.file('index.html', `<!doctype html><html><head><meta charset="utf-8"><title>${escapeXml(title)}</title></head><body>${htmlBody}</body></html>`);
    } else {
      zip.file('index.txt', plainText);
    }
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.${targetFormat}`,
      mimeType: 'application/zip',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: plainText.slice(0, 3000),
    };
  }

  if (targetFormat === 'pdf') {
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const safe = (plainText || ' ').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
    let page = pdfDoc.addPage([595.28, 841.89]);
    let y = 795;
    for (const line of safe.split(/\r?\n/)) {
      if (y < 52) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 795;
      }
      page.drawText(line.slice(0, 95), { x: 48, y, size: 11, font, color: rgb(0.1, 0.12, 0.18) });
      y -= 16;
    }
    const pdfBytes = await pdfDoc.save();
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
      previewText: plainText.slice(0, 3000),
    };
  }

  const outText =
    targetFormat === 'html'
      ? `<!doctype html><html><head><meta charset="utf-8"><title>${escapeXml(title)}</title></head><body>\n${htmlBody}\n</body></html>\n`
      : plainText;
  const mime = targetFormat === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob([outText], { type: mime });
  onProgress({ stage: 'completed', percent: 100 });
  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType: mime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'text',
    previewText: outText.slice(0, 3500),
  };
}
