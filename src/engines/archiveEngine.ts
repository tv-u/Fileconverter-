import JSZip from 'jszip';
import { gzipSync, gunzipSync } from 'fflate';
import { ZIP_BOMB_LIMITS } from './security';
import { createSafeBlob, type ConversionResult, type EngineContext } from './types';

interface ArchiveEntry {
  name: string;
  data: Uint8Array;
}

function writeTarString(buf: Uint8Array, offset: number, length: number, str: string) {
  const encoded = new TextEncoder().encode(str);
  buf.set(encoded.slice(0, length), offset);
}

function writeTarOctal(buf: Uint8Array, offset: number, length: number, num: number) {
  const oct = num.toString(8).padStart(length - 1, '0') + '\0';
  writeTarString(buf, offset, length, oct);
}

function buildTar(entries: ArchiveEntry[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const entry of entries) {
    const header = new Uint8Array(512);
    const cleanName = entry.name.slice(0, 99);
    writeTarString(header, 0, 100, cleanName);
    writeTarOctal(header, 100, 8, 0o644);
    writeTarOctal(header, 108, 8, 0);
    writeTarOctal(header, 116, 8, 0);
    writeTarOctal(header, 124, 12, entry.data.length);
    writeTarOctal(header, 136, 12, Math.floor(Date.now() / 1000));
    header.fill(0x20, 148, 156); // checksum placeholder spaces
    header[156] = 0x30; // '0' regular file
    writeTarString(header, 257, 6, 'ustar\0');
    writeTarString(header, 263, 2, '00');

    let sum = 0;
    for (let i = 0; i < 512; i++) sum += header[i];
    const chk = sum.toString(8).padStart(6, '0') + '\0 ';
    writeTarString(header, 148, 8, chk);

    chunks.push(header);
    chunks.push(entry.data);
    const rem = entry.data.length % 512;
    if (rem > 0) {
      chunks.push(new Uint8Array(512 - rem));
    }
  }
  chunks.push(new Uint8Array(1024)); // two EOF 512-byte blocks
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function parseTar(bytes: Uint8Array): ArchiveEntry[] {
  const entries: ArchiveEntry[] = [];
  let offset = 0;
  let totalSize = 0;
  const decoder = new TextDecoder();

  while (offset + 512 <= bytes.length) {
    const header = bytes.slice(offset, offset + 512);
    const isZero = header.every((b) => b === 0);
    if (isZero) break;

    const name = decoder.decode(header.slice(0, 100)).replace(/\0.*$/, '').trim();
    const sizeStr = decoder.decode(header.slice(124, 136)).replace(/\0.*$/, '').trim();
    const size = parseInt(sizeStr, 8) || 0;
    const typeFlag = header[156];

    offset += 512;
    if (size > 0 && (typeFlag === 0 || typeFlag === 0x30)) {
      totalSize += size;
      if (entries.length >= ZIP_BOMB_LIMITS.maxEntries || totalSize > ZIP_BOMB_LIMITS.maxTotalBytes) {
        throw new Error('Archive exceeds safe extraction size or entry limit.');
      }
      entries.push({
        name: name || `entry_${entries.length + 1}`,
        data: bytes.slice(offset, offset + size),
      });
    }
    offset += Math.ceil(size / 512) * 512;
  }
  return entries;
}

export async function runArchiveEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  const srcExt = file.name.split('.').pop()?.toLowerCase() || 'zip';
  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: `Reading ${srcExt.toUpperCase()} archive...` });

  const buffer = new Uint8Array(await file.arrayBuffer());
  const entries: ArchiveEntry[] = [];
  let totalUncompressed = 0;

  onProgress({ stage: 'parsing', indeterminate: true, detail: 'Inspecting archive entries...' });
  if (srcExt === 'zip') {
    const zip = await JSZip.loadAsync(buffer);
    const keys = Object.keys(zip.files);
    if (keys.length > ZIP_BOMB_LIMITS.maxEntries) {
      throw new Error('ZIP contains too many entries.');
    }
    for (const k of keys) {
      const f = zip.files[k];
      if (f.dir) continue;
      const data = await f.async('uint8array');
      totalUncompressed += data.length;
      if (totalUncompressed > ZIP_BOMB_LIMITS.maxTotalBytes) {
        throw new Error('ZIP uncompressed payload exceeds safe 150 MB limit.');
      }
      entries.push({ name: f.name, data });
    }
  } else if (srcExt === 'tar') {
    entries.push(...parseTar(buffer));
  } else if (srcExt === 'gz' || srcExt === 'tgz') {
    const decompressed = gunzipSync(buffer);
    if (decompressed.length > ZIP_BOMB_LIMITS.maxTotalBytes) {
      throw new Error('Decompressed GZIP payload exceeds safe 150 MB limit.');
    }
    // Check if inner payload is a TAR archive (ustar magic at offset 257)
    const ustar = decompressed.length > 263 && String.fromCharCode(...decompressed.slice(257, 262)) === 'ustar';
    if (ustar) {
      entries.push(...parseTar(decompressed));
    } else {
      const innerName = file.name.replace(/\.gz$/i, '') || 'extracted_file';
      entries.push({ name: innerName, data: decompressed });
    }
  } else {
    throw new Error(`Unsupported source archive format: ${srcExt}`);
  }

  onProgress({ stage: 'encoding', indeterminate: true, detail: `Packing ${entries.length} entries into ${targetFormat.toUpperCase()}...` });
  let outBytes: Uint8Array;
  let mimeType = 'application/octet-stream';
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const level = Math.min(9, Math.max(1, settings.compressionLevel || 6)) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

  if (targetFormat === 'zip') {
    const outZip = new JSZip();
    for (const entry of entries) {
      outZip.file(entry.name, entry.data);
    }
    outBytes = await outZip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level },
    });
    mimeType = 'application/zip';
  } else if (targetFormat === 'tar') {
    outBytes = buildTar(entries);
    mimeType = 'application/x-tar';
  } else if (targetFormat === 'gz' || targetFormat === 'tgz') {
    const tarBytes = entries.length === 1 && targetFormat === 'gz' ? entries[0].data : buildTar(entries);
    outBytes = gzipSync(tarBytes, { level });
    mimeType = 'application/gzip';
  } else {
    throw new Error(`Unsupported target archive format: ${targetFormat}`);
  }

  const blob = createSafeBlob(outBytes, mimeType);
  const manifestPreview = entries
    .slice(0, 40)
    .map((e, i) => `${i + 1}. ${e.name} (${e.data.length} bytes)`)
    .join('\n');

  onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });
  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'text',
    previewText: `Archive entries (${entries.length}):\n${manifestPreview}`,
  };
}
