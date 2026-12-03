export interface ValidationResult {
  valid: boolean;
  errorKey?: string;
  errorDetail?: string;
  detectedFormat?: string;
}

const TEXT_COMPATIBLE_FORMATS = new Set([
  'txt', 'md', 'markdown', 'html', 'htm', 'svg', 'xml', 'json', 'json5', 'hjson',
  'ndjson', 'csv', 'tsv', 'yaml', 'yml', 'toml', 'ini', 'properties', 'sql',
  'sql-postgresql', 'sql-mysql', 'sql-sqlite', 'sql-sql-server', 'rtf', 'latex',
  'tex', 'ics', 'vcf', 'srt', 'vtt', 'webvtt', 'ass', 'ssa', 'sbv', 'ttml',
  'dfxp', 'lrc', 'stl', 'sub', 'sami', 'fb2', 'ppm', 'pgm', 'pbm', 'pnm',
  'graphql', 'openapi-swagger', 'json-schema', 'rdf', 'turtle'
]);

export function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  if (parts.length < 2) return '';
  const ext = parts[parts.length - 1];
  if (ext === 'jpeg') return 'jpg';
  if (ext === 'htm') return 'html';
  if (ext === 'markdown') return 'md';
  if (ext === 'yml') return 'yaml';
  if (ext === 'webvtt') return 'vtt';
  return ext;
}

function startsWithBytes(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, len: number): string {
  if (bytes.length < offset + len) return '';
  return String.fromCharCode(...bytes.slice(offset, offset + len));
}

export async function detectMagicFormat(file: File): Promise<{ detectedFormat: string; isBinary: boolean }> {
  const headerSlice = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const ext = getExtension(file.name);

  if (startsWithBytes(headerSlice, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { detectedFormat: 'pdf', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { detectedFormat: 'png', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0xff, 0xd8, 0xff])) {
    return { detectedFormat: ext === 'jfif' ? 'jfif' : 'jpg', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'GIF8') {
    return { detectedFormat: 'gif', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'RIFF' && asciiAt(headerSlice, 8, 4) === 'WEBP') {
    return { detectedFormat: 'webp', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'RIFF' && asciiAt(headerSlice, 8, 4) === 'WAVE') {
    return { detectedFormat: 'wav', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'FORM' && asciiAt(headerSlice, 8, 4) === 'AIFF') {
    return { detectedFormat: 'aiff', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === '.snd') {
    return { detectedFormat: ext === 'snd' ? 'snd' : 'au', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'caff') {
    return { detectedFormat: 'caf', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0x42, 0x4d])) {
    return { detectedFormat: 'bmp', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0x00, 0x00, 0x01, 0x00])) {
    return { detectedFormat: 'ico', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0x1f, 0x8b])) {
    return { detectedFormat: ext === 'tgz' ? 'tgz' : 'gz', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0x50, 0x4b, 0x03, 0x04]) || startsWithBytes(headerSlice, [0x50, 0x4b, 0x05, 0x06])) {
    // ZIP container: docx, xlsx, pptx, odt, ods, epub, cbz, htmlz, txtz, zip
    if (['docx', 'xlsx', 'pptx', 'odt', 'ods', 'epub', 'cbz', 'htmlz', 'txtz'].includes(ext)) {
      return { detectedFormat: ext, isBinary: true };
    }
    return { detectedFormat: 'zip', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'wOFF') {
    return { detectedFormat: 'woff', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'OTTO') {
    return { detectedFormat: 'otf', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0x00, 0x01, 0x00, 0x00])) {
    return { detectedFormat: 'ttf', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'OggS') {
    return { detectedFormat: ext === 'ogv' ? 'ogv' : 'ogg', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 4) === 'fLaC') {
    return { detectedFormat: 'flac', isBinary: true };
  }
  if (startsWithBytes(headerSlice, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { detectedFormat: 'webm', isBinary: true };
  }
  if (asciiAt(headerSlice, 4, 4) === 'ftyp') {
    if (['mov', 'm4v', 'm4a'].includes(ext)) {
      return { detectedFormat: ext, isBinary: true };
    }
    return { detectedFormat: 'mp4', isBinary: true };
  }
  if (asciiAt(headerSlice, 0, 3) === 'ID3' || (headerSlice[0] === 0xff && (headerSlice[1] & 0xe0) === 0xe0)) {
    return { detectedFormat: 'mp3', isBinary: true };
  }
  // Netpbm magic (P1..P6)
  if (headerSlice[0] === 0x50 && headerSlice[1] >= 0x31 && headerSlice[1] <= 0x36) {
    if (['ppm', 'pgm', 'pbm', 'pnm'].includes(ext)) {
      return { detectedFormat: ext, isBinary: true };
    }
  }

  return { detectedFormat: ext || 'txt', isBinary: false };
}

export async function validateInputFile(
  file: File,
  allowedFormats: string[],
  maxSizeBytes: number
): Promise<ValidationResult> {
  if (!file || file.size === 0) {
    return { valid: false, errorKey: 'errors.corruptFile', errorDetail: 'Empty file (0 bytes).' };
  }
  if (file.size > maxSizeBytes) {
    return { valid: false, errorKey: 'errors.fileTooLarge' };
  }

  const ext = getExtension(file.name);
  const { detectedFormat, isBinary } = await detectMagicFormat(file);

  // Reject executable binaries immediately
  const firstTwo = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (
    startsWithBytes(firstTwo, [0x4d, 0x5a]) || // MZ (EXE/DLL)
    startsWithBytes(firstTwo, [0x7f, 0x45, 0x4c, 0x46]) // ELF
  ) {
    return { valid: false, errorKey: 'errors.invalidFile', errorDetail: 'Executable binaries are not permitted.' };
  }

  const normalizedAllowed = new Set(
    allowedFormats.map((f) => {
      if (f === 'jpeg') return 'jpg';
      if (f === 'markdown') return 'md';
      if (f === 'webvtt') return 'vtt';
      if (f === 'latex' || f === 'tex') return f;
      if (f.startsWith('sql')) return 'sql';
      return f;
    })
  );

  // If tool is generic 'video' or 'audio', allow container variants
  if (normalizedAllowed.has('video') && ['mp4', 'webm', 'mov', 'm4v', 'ogv'].includes(detectedFormat)) {
    return { valid: true, detectedFormat };
  }
  if (normalizedAllowed.has('audio') && ['mp3', 'wav', 'ogg', 'aac', 'm4a', 'flac', 'webm', 'aiff', 'au', 'snd', 'caf'].includes(detectedFormat)) {
    return { valid: true, detectedFormat };
  }

  // Verify extension matches expected or alias
  const normalizedExt = ext.startsWith('sql') ? 'sql' : ext;
  if (normalizedExt && !normalizedAllowed.has(normalizedExt)) {
    // Special case: .tex and .latex interchangeable
    if (!((normalizedExt === 'tex' && normalizedAllowed.has('latex')) || (normalizedExt === 'latex' && normalizedAllowed.has('tex')))) {
      return {
        valid: false,
        errorKey: 'errors.unsupportedFormat',
        errorDetail: `Expected ${allowedFormats.join(', ').toUpperCase()}, got .${ext || 'unknown'}`,
      };
    }
  }

  // Verify binary signature doesn't contradict text format or wrong binary format
  if (isBinary && TEXT_COMPATIBLE_FORMATS.has(allowedFormats[0])) {
    return {
      valid: false,
      errorKey: 'errors.mimeMismatch',
      errorDetail: `File header indicates binary ${detectedFormat.toUpperCase()}, not ${allowedFormats[0].toUpperCase()}.`,
    };
  }

  // Strict binary magic check for key binary types (skip strict single-type mismatch when tool allows multiple image formats)
  const primary = allowedFormats[0];
  if (allowedFormats.length === 1) {
    if (primary === 'pdf' && detectedFormat !== 'pdf') {
      return { valid: false, errorKey: 'errors.mimeMismatch', errorDetail: 'Missing %PDF- file header.' };
    }
    if (primary === 'png' && detectedFormat !== 'png') {
      return { valid: false, errorKey: 'errors.mimeMismatch', errorDetail: 'Missing PNG signature.' };
    }
    if ((primary === 'jpg' || primary === 'jfif') && detectedFormat !== 'jpg' && detectedFormat !== 'jfif') {
      return { valid: false, errorKey: 'errors.mimeMismatch', errorDetail: 'Missing JPEG SOI signature.' };
    }
    if (primary === 'gif' && detectedFormat !== 'gif') {
      return { valid: false, errorKey: 'errors.mimeMismatch', errorDetail: 'Missing GIF8 header.' };
    }
    if (primary === 'zip' && detectedFormat !== 'zip') {
      return { valid: false, errorKey: 'errors.mimeMismatch', errorDetail: 'Missing PK ZIP signature.' };
    }
  }

  return { valid: true, detectedFormat };
}

export async function verifyOutputBlob(blob: Blob, targetFormat: string): Promise<boolean> {
  if (!blob || blob.size === 0) return false;
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  if (targetFormat === 'pdf') return asciiAt(head, 0, 5) === '%PDF-';
  if (targetFormat === 'png') return startsWithBytes(head, [0x89, 0x50, 0x4e, 0x47]);
  if (targetFormat === 'jpg' || targetFormat === 'jfif') return startsWithBytes(head, [0xff, 0xd8, 0xff]);
  if (targetFormat === 'gif') return asciiAt(head, 0, 4) === 'GIF8';
  if (targetFormat === 'bmp') return startsWithBytes(head, [0x42, 0x4d]);
  if (targetFormat === 'ico') return startsWithBytes(head, [0x00, 0x00, 0x01, 0x00]);
  if (['zip', 'docx', 'xlsx', 'pptx', 'epub', 'cbz', 'htmlz', 'txtz'].includes(targetFormat)) {
    return startsWithBytes(head, [0x50, 0x4b, 0x03, 0x04]) || startsWithBytes(head, [0x50, 0x4b, 0x05, 0x06]);
  }
  if (targetFormat === 'gz' || targetFormat === 'tgz') return startsWithBytes(head, [0x1f, 0x8b]);
  if (targetFormat === 'wav') return asciiAt(head, 0, 4) === 'RIFF' && asciiAt(head, 8, 4) === 'WAVE';
  if (targetFormat === 'aiff') return asciiAt(head, 0, 4) === 'FORM' && asciiAt(head, 8, 4) === 'AIFF';
  if (targetFormat === 'woff') return asciiAt(head, 0, 4) === 'wOFF';
  return true;
}

export function sanitizePreviewMarkup(markup: string): string {
  return markup
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, 'blocked:');
}

export const ZIP_BOMB_LIMITS = {
  maxEntries: 2000,
  maxTotalBytes: 150 * 1024 * 1024,
};
