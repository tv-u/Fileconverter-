import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { PDFDocument } from 'pdf-lib';
import { createSafeBlob, type ConversionResult, type EngineContext } from './types';

function encodeBmp(imageData: ImageData): Uint8Array {
  const { width, height, data } = imageData;
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowStride * height;
  const fileSize = 54 + pixelArraySize;
  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42);
  view.setUint8(1, 0x4d);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  const bytes = new Uint8Array(buf);
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const dstOffset = 54 + y * rowStride;
    for (let x = 0; x < width; x++) {
      const s = (srcRow * width + x) * 4;
      const d = dstOffset + x * 3;
      bytes[d] = data[s + 2]; // B
      bytes[d + 1] = data[s + 1]; // G
      bytes[d + 2] = data[s]; // R
    }
  }
  return bytes;
}

function encodeTga(imageData: ImageData): Uint8Array {
  const { width, height, data } = imageData;
  const header = new Uint8Array(18);
  header[2] = 2; // uncompressed true-color
  header[12] = width & 0xff;
  header[13] = (width >> 8) & 0xff;
  header[14] = height & 0xff;
  header[15] = (height >> 8) & 0xff;
  header[16] = 32; // 32 bpp BGRA
  header[17] = 0x28; // top-left origin + 8 alpha bits

  const out = new Uint8Array(18 + width * height * 4);
  out.set(header, 0);
  for (let i = 0; i < width * height; i++) {
    const s = i * 4;
    const d = 18 + s;
    out[d] = data[s + 2];
    out[d + 1] = data[s + 1];
    out[d + 2] = data[s];
    out[d + 3] = data[s + 3];
  }
  return out;
}

function decodeTgaToImageData(bytes: Uint8Array): ImageData {
  const width = bytes[12] | (bytes[13] << 8);
  const height = bytes[14] | (bytes[15] << 8);
  const bpp = bytes[16];
  const topOrigin = (bytes[17] & 0x20) !== 0;
  const idLen = bytes[0];
  const offset = 18 + idLen;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const step = bpp === 32 ? 4 : 3;

  for (let y = 0; y < height; y++) {
    const dstY = topOrigin ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const s = offset + (y * width + x) * step;
      const d = (dstY * width + x) * 4;
      rgba[d] = bytes[s + 2] ?? 0;
      rgba[d + 1] = bytes[s + 1] ?? 0;
      rgba[d + 2] = bytes[s] ?? 0;
      rgba[d + 3] = step === 4 ? bytes[s + 3] ?? 255 : 255;
    }
  }
  return new ImageData(rgba, width, height);
}

function encodeNetpbm(imageData: ImageData, fmt: 'ppm' | 'pgm' | 'pbm' | 'pnm'): Uint8Array {
  const { width, height, data } = imageData;
  if (fmt === 'pgm') {
    const header = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
    const pixels = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const s = i * 4;
      pixels[i] = Math.round(0.299 * data[s] + 0.587 * data[s + 1] + 0.114 * data[s + 2]);
    }
    const out = new Uint8Array(header.length + pixels.length);
    out.set(header, 0);
    out.set(pixels, header.length);
    return out;
  }
  if (fmt === 'pbm') {
    const rows: string[] = [`P1`, `${width} ${height}`];
    for (let y = 0; y < height; y++) {
      const line: string[] = [];
      for (let x = 0; x < width; x++) {
        const s = (y * width + x) * 4;
        const lum = 0.299 * data[s] + 0.587 * data[s + 1] + 0.114 * data[s + 2];
        line.push(lum < 128 ? '1' : '0');
      }
      rows.push(line.join(' '));
    }
    return new TextEncoder().encode(rows.join('\n') + '\n');
  }
  // P6 binary PPM / PNM
  const header = new TextEncoder().encode(`P6\n${width} ${height}\n255\n`);
  const pixels = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const s = i * 4;
    const d = i * 3;
    pixels[d] = data[s];
    pixels[d + 1] = data[s + 1];
    pixels[d + 2] = data[s + 2];
  }
  const out = new Uint8Array(header.length + pixels.length);
  out.set(header, 0);
  out.set(pixels, header.length);
  return out;
}

function decodeNetpbmToImageData(bytes: Uint8Array): ImageData {
  // Parse Netpbm header tokens
  let idx = 0;
  const tokens: string[] = [];
  while (tokens.length < 4 && idx < bytes.length) {
    while (idx < bytes.length && /\s/.test(String.fromCharCode(bytes[idx]))) idx++;
    if (bytes[idx] === 0x23) {
      while (idx < bytes.length && bytes[idx] !== 0x0a) idx++;
      continue;
    }
    let tok = '';
    while (idx < bytes.length && !/\s/.test(String.fromCharCode(bytes[idx]))) {
      tok += String.fromCharCode(bytes[idx++]);
    }
    if (tok) tokens.push(tok);
    if (tokens[0] === 'P1' || tokens[0] === 'P4') {
      if (tokens.length === 3) break;
    }
  }
  idx++; // skip single whitespace after header
  const magic = tokens[0];
  const width = parseInt(tokens[1], 10);
  const height = parseInt(tokens[2], 10);
  const rgba = new Uint8ClampedArray(width * height * 4);

  if (magic === 'P6') {
    for (let i = 0; i < width * height; i++) {
      const s = idx + i * 3;
      const d = i * 4;
      rgba[d] = bytes[s] ?? 0;
      rgba[d + 1] = bytes[s + 1] ?? 0;
      rgba[d + 2] = bytes[s + 2] ?? 0;
      rgba[d + 3] = 255;
    }
  } else if (magic === 'P5') {
    for (let i = 0; i < width * height; i++) {
      const v = bytes[idx + i] ?? 0;
      const d = i * 4;
      rgba[d] = v; rgba[d + 1] = v; rgba[d + 2] = v; rgba[d + 3] = 255;
    }
  } else {
    const rest = new TextDecoder().decode(bytes.slice(idx)).trim().split(/\s+/).map(Number);
    if (magic === 'P3') {
      for (let i = 0; i < width * height; i++) {
        const d = i * 4;
        rgba[d] = rest[i * 3] ?? 0;
        rgba[d + 1] = rest[i * 3 + 1] ?? 0;
        rgba[d + 2] = rest[i * 3 + 2] ?? 0;
        rgba[d + 3] = 255;
      }
    } else {
      for (let i = 0; i < width * height; i++) {
        const v = rest[i] === 1 ? 0 : 255;
        const d = i * 4;
        rgba[d] = v; rgba[d + 1] = v; rgba[d + 2] = v; rgba[d + 3] = 255;
      }
    }
  }
  return new ImageData(rgba, width, height);
}

async function encodeIcoFromCanvas(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  // Resize into a crisp 256x256 (max ICO spec) PNG-wrapped ICO
  const icoCanvas = document.createElement('canvas');
  const targetDim = Math.min(256, Math.max(canvas.width, canvas.height));
  icoCanvas.width = targetDim;
  icoCanvas.height = targetDim;
  const ctx = icoCanvas.getContext('2d')!;
  const scale = Math.min(targetDim / canvas.width, targetDim / canvas.height);
  const w = Math.round(canvas.width * scale);
  const h = Math.round(canvas.height * scale);
  ctx.drawImage(canvas, Math.round((targetDim - w) / 2), Math.round((targetDim - h) / 2), w, h);

  const pngBlob = await new Promise<Blob>((resolve, reject) =>
    icoCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png')
  );
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const ico = new Uint8Array(22 + pngBytes.length);
  const view = new DataView(ico.buffer);

  // ICONDIR
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, 1, true); // 1 image

  // ICONDIRENTRY
  ico[6] = targetDim === 256 ? 0 : targetDim;
  ico[7] = targetDim === 256 ? 0 : targetDim;
  ico[8] = 0;
  ico[9] = 0;
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, 22, true);
  ico.set(pngBytes, 22);
  return ico;
}

export async function canvasToTargetBlob(
  canvas: HTMLCanvasElement,
  targetFormat: string,
  quality: number
): Promise<{ blob: Blob; mime: string }> {
  const ctx = canvas.getContext('2d')!;
  if (targetFormat === 'jpg' || targetFormat === 'jpeg' || targetFormat === 'jfif') {
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('JPEG encode failed'))), 'image/jpeg', quality)
    );
    return { blob, mime: 'image/jpeg' };
  }
  if (targetFormat === 'png') {
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG encode failed'))), 'image/png')
    );
    return { blob, mime: 'image/png' };
  }
  if (targetFormat === 'webp') {
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('WEBP encode failed'))), 'image/webp', quality)
    );
    return { blob, mime: 'image/webp' };
  }
  if (targetFormat === 'avif') {
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('AVIF encoding is not supported by this browser'))), 'image/avif', quality)
    );
    return { blob, mime: 'image/avif' };
  }
  if (targetFormat === 'gif') {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const palette = quantize(imgData.data, 256);
    const index = applyPalette(imgData.data, palette);
    const gif = GIFEncoder();
    gif.writeFrame(index, canvas.width, canvas.height, { palette });
    gif.finish();
    return { blob: createSafeBlob(gif.bytes(), 'image/gif'), mime: 'image/gif' };
  }
  if (targetFormat === 'bmp') {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { blob: createSafeBlob(encodeBmp(imgData), 'image/bmp'), mime: 'image/bmp' };
  }
  if (targetFormat === 'tga') {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { blob: createSafeBlob(encodeTga(imgData), 'image/x-tga'), mime: 'image/x-tga' };
  }
  if (targetFormat === 'ppm' || targetFormat === 'pgm' || targetFormat === 'pbm' || targetFormat === 'pnm') {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { blob: createSafeBlob(encodeNetpbm(imgData, targetFormat), 'image/x-portable-anymap'), mime: 'image/x-portable-anymap' };
  }
  if (targetFormat === 'ico') {
    const ico = await encodeIcoFromCanvas(canvas);
    return { blob: createSafeBlob(ico, 'image/x-icon'), mime: 'image/x-icon' };
  }
  if (targetFormat === 'svg') {
    const dataUrl = canvas.toDataURL('image/png');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">\n  <image href="${dataUrl}" width="${canvas.width}" height="${canvas.height}" />\n</svg>\n`;
    return { blob: new Blob([svg], { type: 'image/svg+xml' }), mime: 'image/svg+xml' };
  }
  if (targetFormat === 'pdf') {
    const pdfDoc = await PDFDocument.create();
    const pngBlob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG encode failed'))), 'image/png')
    );
    const pngImg = await pdfDoc.embedPng(await pngBlob.arrayBuffer());
    const page = pdfDoc.addPage([canvas.width, canvas.height]);
    page.drawImage(pngImg, { x: 0, y: 0, width: canvas.width, height: canvas.height });
    const pdfBytes = await pdfDoc.save();
    return { blob: createSafeBlob(pdfBytes, 'application/pdf'), mime: 'application/pdf' };
  }

  throw new Error(`Unsupported target image format: ${targetFormat}`);
}

async function loadSourceImageToCanvas(file: File, settingsWidth?: number, bgColor?: string, needsOpaqueBg?: boolean): Promise<HTMLCanvasElement> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  if (ext === 'tga') {
    const imgData = decodeTgaToImageData(new Uint8Array(await file.arrayBuffer()));
    canvas.width = imgData.width;
    canvas.height = imgData.height;
    ctx.putImageData(imgData, 0, 0);
  } else if (ext === 'ppm' || ext === 'pgm' || ext === 'pbm' || ext === 'pnm') {
    const imgData = decodeNetpbmToImageData(new Uint8Array(await file.arrayBuffer()));
    canvas.width = imgData.width;
    canvas.height = imgData.height;
    ctx.putImageData(imgData, 0, 0);
  } else {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Browser could not decode this image file.'));
        el.src = url;
      });
      const targetW = settingsWidth && settingsWidth > 0 ? settingsWidth : img.naturalWidth || 800;
      const ratio = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 1;
      const targetH = Math.max(1, Math.round(targetW * ratio));
      canvas.width = targetW;
      canvas.height = targetH;
      if (needsOpaqueBg) {
        ctx.fillStyle = bgColor || '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return canvas;
}

export async function runImageEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  const quality = Math.min(1, Math.max(0.1, settings.quality ?? 0.92));
  const needsOpaqueBg = ['jpg', 'jpeg', 'jfif', 'bmp', 'pdf'].includes(targetFormat);

  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: 'Decoding source image...' });
  const canvas = await loadSourceImageToCanvas(file, settings.resizeWidth, settings.backgroundColor, needsOpaqueBg);

  onProgress({ stage: 'encoding', indeterminate: true, detail: `Encoding ${targetFormat.toUpperCase()}...` });
  const { blob, mime } = await canvasToTargetBlob(canvas, targetFormat, quality);
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const previewUrl =
    targetFormat === 'pdf' || typeof URL.createObjectURL !== 'function' ? undefined : URL.createObjectURL(blob);

  onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });
  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType: mime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: targetFormat === 'pdf' ? 'pdf' : 'image',
    previewUrl,
  };
}
