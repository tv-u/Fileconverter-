import opentype from 'opentype.js';
import { inflateSync, deflateSync } from 'fflate';
import { createSafeBlob, type ConversionResult, type EngineContext } from './types';

function unwrapWoffToSfnt(woffBytes: Uint8Array): ArrayBuffer {
  const view = new DataView(woffBytes.buffer, woffBytes.byteOffset, woffBytes.byteLength);
  const sig = String.fromCharCode(...woffBytes.slice(0, 4));
  if (sig !== 'wOFF') {
    return woffBytes.buffer.slice(woffBytes.byteOffset, woffBytes.byteOffset + woffBytes.byteLength) as ArrayBuffer;
  }

  const flavor = view.getUint32(4, false);
  const numTables = view.getUint16(12, false);

  const tables: { tag: number; origChecksum: number; data: Uint8Array }[] = [];
  let dirOffset = 44;
  for (let i = 0; i < numTables; i++) {
    const tag = view.getUint32(dirOffset, false);
    const offset = view.getUint32(dirOffset + 4, false);
    const compLength = view.getUint32(dirOffset + 8, false);
    const origLength = view.getUint32(dirOffset + 12, false);
    const origChecksum = view.getUint32(dirOffset + 16, false);
    const compressedSlice = woffBytes.slice(offset, offset + compLength);
    const rawTable = compLength < origLength ? inflateSync(compressedSlice) : compressedSlice;
    tables.push({ tag, origChecksum, data: rawTable });
    dirOffset += 20;
  }

  const sfntHeaderSize = 12 + numTables * 16;
  let totalSize = sfntHeaderSize;
  for (const t of tables) {
    totalSize += Math.ceil(t.data.length / 4) * 4;
  }

  const out = new Uint8Array(totalSize);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, flavor, false);
  outView.setUint16(4, numTables, false);

  const maxPow2 = Math.pow(2, Math.floor(Math.log2(numTables || 1)));
  const searchRange = maxPow2 * 16;
  const entrySelector = Math.floor(Math.log2(maxPow2 || 1));
  const rangeShift = numTables * 16 - searchRange;

  outView.setUint16(6, searchRange, false);
  outView.setUint16(8, entrySelector, false);
  outView.setUint16(10, rangeShift, false);

  let dataCursor = sfntHeaderSize;
  tables.forEach((t, idx) => {
    const recOff = 12 + idx * 16;
    outView.setUint32(recOff, t.tag, false);
    outView.setUint32(recOff + 4, t.origChecksum, false);
    outView.setUint32(recOff + 8, dataCursor, false);
    outView.setUint32(recOff + 12, t.data.length, false);
    out.set(t.data, dataCursor);
    dataCursor += Math.ceil(t.data.length / 4) * 4;
  });

  return out.buffer;
}

function packSfntToWoff(sfntBytes: Uint8Array): Uint8Array {
  const view = new DataView(sfntBytes.buffer, sfntBytes.byteOffset, sfntBytes.byteLength);
  const flavor = view.getUint32(0, false);
  const numTables = view.getUint16(4, false);

  const tables: { tag: number; checksum: number; origLen: number; comp: Uint8Array }[] = [];
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = view.getUint32(rec, false);
    const checksum = view.getUint32(rec + 4, false);
    const offset = view.getUint32(rec + 8, false);
    const origLen = view.getUint32(rec + 12, false);
    const raw = sfntBytes.slice(offset, offset + origLen);
    const deflated = deflateSync(raw);
    const comp = deflated.length < raw.length ? deflated : raw;
    tables.push({ tag, checksum, origLen, comp });
  }

  const headerAndDir = 44 + numTables * 20;
  let totalWoffSize = headerAndDir;
  for (const t of tables) {
    totalWoffSize += Math.ceil(t.comp.length / 4) * 4;
  }

  const out = new Uint8Array(totalWoffSize);
  const outView = new DataView(out.buffer);
  out.set([0x77, 0x4f, 0x46, 0x46], 0); // "wOFF"
  outView.setUint32(4, flavor, false);
  outView.setUint32(8, totalWoffSize, false);
  outView.setUint16(12, numTables, false);
  outView.setUint16(14, 0, false);
  outView.setUint32(16, sfntBytes.length, false);
  outView.setUint16(20, 1, false);
  outView.setUint16(22, 0, false);

  let dataOffset = headerAndDir;
  tables.forEach((t, idx) => {
    const dOff = 44 + idx * 20;
    outView.setUint32(dOff, t.tag, false);
    outView.setUint32(dOff + 4, dataOffset, false);
    outView.setUint32(dOff + 8, t.comp.length, false);
    outView.setUint32(dOff + 12, t.origLen, false);
    outView.setUint32(dOff + 16, t.checksum, false);
    out.set(t.comp, dataOffset);
    dataOffset += Math.ceil(t.comp.length / 4) * 4;
  });

  return out;
}

export async function runFontEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, onProgress } = ctx;
  const baseName = file.name.replace(/\.[^.]+$/, '');

  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: 'Reading font tables...' });
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const sfntBuffer = unwrapWoffToSfnt(rawBytes);

  onProgress({ stage: 'parsing', indeterminate: true, detail: 'Parsing OpenType glyph outlines...' });
  const font = opentype.parse(sfntBuffer);
  const fontFamily = font.names.fontFamily?.en || baseName;

  onProgress({ stage: 'encoding', indeterminate: true, detail: `Exporting ${targetFormat.toUpperCase()} font...` });
  if (targetFormat === 'svg') {
    const glyphsSvg: string[] = [];
    const maxGlyphs = Math.min(font.glyphs.length, 256);
    for (let i = 0; i < maxGlyphs; i++) {
      const g = font.glyphs.get(i);
      const path = g.getPath(0, 0, font.unitsPerEm).toPathData(2);
      if (path) {
        const unicodeAttr = g.unicode ? ` unicode="&#${g.unicode};"` : '';
        glyphsSvg.push(`    <glyph glyph-name="${g.name || `g${i}`}"${unicodeAttr} horiz-adv-x="${g.advanceWidth || 500}" d="${path}" />`);
      }
    }
    const svg = `<?xml version="1.0" standalone="no"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg xmlns="http://www.w3.org/2000/svg">\n<defs>\n  <font id="${fontFamily.replace(/\s+/g, '-')}" horiz-adv-x="${font.unitsPerEm}">\n    <font-face font-family="${fontFamily}" units-per-em="${font.unitsPerEm}" ascent="${font.ascender}" descent="${font.descender}" />\n${glyphsSvg.join('\n')}\n  </font>\n</defs>\n</svg>\n`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.svg`,
      mimeType: 'image/svg+xml',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Font Family: ${fontFamily}\nUnits/Em: ${font.unitsPerEm}\nGlyphs exported: ${glyphsSvg.length}\n\n${svg.slice(0, 2000)}`,
    };
  }

  if (targetFormat === 'woff') {
    const sfntArrayBuffer = font.toArrayBuffer();
    const woffBytes = packSfntToWoff(new Uint8Array(sfntArrayBuffer));
    const blob = createSafeBlob(woffBytes, 'font/woff');
    onProgress({ stage: 'completed', percent: 100 });
    return {
      blob,
      filename: `${baseName}.woff`,
      mimeType: 'font/woff',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'text',
      previewText: `Font Family: ${fontFamily}\nGlyph count: ${font.glyphs.length}\nPacked into compressed WOFF (${blob.size} bytes).`,
    };
  }

  // TTF / OTF SFNT binary export via opentype.js
  const outBuf = font.toArrayBuffer();
  const mime = targetFormat === 'otf' ? 'font/otf' : 'font/ttf';
  const blob = new Blob([outBuf], { type: mime });
  onProgress({ stage: 'completed', percent: 100 });

  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType: mime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'text',
    previewText: `Font Family: ${fontFamily}\nGlyph count: ${font.glyphs.length}\nUnits per Em: ${font.unitsPerEm}`,
  };
}
