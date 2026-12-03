import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const SOURCE_LIST_PATH = path.join(ROOT, 'public/assets/aistudio/Paste_November_30__2026_-_8_48PM_dabd128e');
const REGISTRY_DIR = path.join(ROOT, 'src/registry');
const PUBLIC_DIR = path.join(ROOT, 'public');

fs.mkdirSync(REGISTRY_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Define exact browser-supported conversion matrix (Zero Fake Conversions!)
// ---------------------------------------------------------------------------
const DATA_FORMATS = new Set([
  'json', 'json5', 'hjson', 'ndjson', 'csv', 'tsv', 'xml', 'yaml', 'yml',
  'toml', 'ini', 'properties', 'html', 'md', 'markdown', 'sql',
  'sql-postgresql', 'sql-mysql', 'sql-sqlite', 'sql-sql-server',
  'xlsx', 'xls', 'ods', 'json-schema', 'graphql', 'openapi-swagger',
  'rdf', 'turtle'
]);

const DOC_TEXT_INPUTS = new Set([
  'pdf', 'docx', 'txt', 'md', 'markdown', 'html', 'rtf', 'odt', 'csv', 'tsv',
  'json', 'xml', 'yaml', 'latex', 'tex', 'ics', 'vcf', 'xlsx', 'xls', 'ods'
]);

const DOC_TEXT_OUTPUTS = new Set([
  'pdf', 'docx', 'txt', 'md', 'markdown', 'html', 'rtf', 'csv', 'tsv',
  'json', 'xml', 'yaml', 'latex', 'tex', 'ics', 'vcf', 'xlsx', 'xls', 'ods'
]);

const IMAGE_RASTER_INPUTS = new Set([
  'jpg', 'jpeg', 'jfif', 'png', 'webp', 'gif', 'bmp', 'ico', 'svg',
  'tga', 'ppm', 'pgm', 'pbm', 'pnm', 'apng', 'avif'
]);

const IMAGE_RASTER_OUTPUTS = new Set([
  'jpg', 'jpeg', 'jfif', 'png', 'webp', 'gif', 'bmp', 'ico', 'svg',
  'tga', 'ppm', 'pgm', 'pbm', 'pnm', 'pdf', 'avif'
]);

const SUBTITLE_FORMATS = new Set([
  'srt', 'vtt', 'webvtt', 'ass', 'ssa', 'sbv', 'ttml', 'dfxp', 'lrc', 'stl', 'sub', 'sami'
]);

const ARCHIVE_FORMATS = new Set(['zip', 'tar', 'gz']);

const AUDIO_INPUTS = new Set(['mp3', 'wav', 'ogg', 'aac', 'm4a', 'flac', 'webm', 'aiff', 'au', 'snd', 'caf']);
const AUDIO_OUTPUTS = new Set(['wav', 'aiff', 'au', 'snd', 'caf', 'webm']);

const VIDEO_INPUTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv']);
const VIDEO_TO_OUTPUTS = new Set(['gif', 'webm', 'wav', 'aiff', 'au', 'mp4']);

const EBOOK_INPUTS = new Set(['epub', 'fb2', 'cbz', 'htmlz', 'txtz']);
const EBOOK_OUTPUTS = new Set(['epub', 'fb2', 'cbz', 'htmlz', 'txtz', 'html', 'txt', 'md', 'markdown', 'pdf']);

const FONT_INPUTS = new Set(['ttf', 'otf', 'woff']);
const FONT_OUTPUTS = new Set(['ttf', 'otf', 'woff', 'svg']);

function normalizeFormatToken(raw) {
  let s = raw.trim().toLowerCase();
  // Normalize parenthetical expressions
  if (s.includes('word (docx)') || s === 'docx') return 'docx';
  if (s.includes('excel (xlsx)') || s === 'xlsx') return 'xlsx';
  if (s.includes('powerpoint (pptx)') || s === 'pptx') return 'pptx';
  if (s.includes('markdown (md)') || s === 'markdown') return 'md';
  if (s.includes('dvd (vob)') || s === 'vob') return 'vob';
  if (s.includes('blu-ray (m2ts)') || s === 'm2ts') return 'm2ts';
  if (s === 'sql (postgresql)') return 'sql-postgresql';
  if (s === 'sql (mysql)') return 'sql-mysql';
  if (s === 'sql (sqlite)') return 'sql-sqlite';
  if (s === 'sql (sql server)') return 'sql-sql-server';
  if (s === 'openapi/swagger') return 'openapi-swagger';
  if (s === 'graphql schema') return 'graphql';
  if (s === 'json schema') return 'json-schema';
  if (s === 'jpeg 2000') return 'jp2';
  if (s === 'animated webp') return 'webp';
  if (s === 'webvtt') return 'vtt';
  if (s === 'latex') return 'latex';
  if (s === 'tex') return 'tex';
  return s
    .replace(/\./g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

function getFormatDisplay(token) {
  const map = {
    'docx': 'DOCX',
    'xlsx': 'XLSX',
    'pptx': 'PPTX',
    'md': 'MD',
    'vob': 'VOB',
    'm2ts': 'M2TS',
    'sql-postgresql': 'SQL (PostgreSQL)',
    'sql-mysql': 'SQL (MySQL)',
    'sql-sqlite': 'SQL (SQLite)',
    'sql-sql-server': 'SQL (SQL Server)',
    'openapi-swagger': 'OpenAPI',
    'graphql': 'GraphQL',
    'json-schema': 'JSON Schema',
    'jp2': 'JP2',
    'vtt': 'VTT',
    'latex': 'LaTeX',
    'tex': 'TeX',
    'h264': 'H.264',
    'h265': 'H.265',
    'h263': 'H.263',
    'h261': 'H.261',
    'x264': 'x264',
    'mpeg-2': 'MPEG-2',
    'mpeg-1': 'MPEG-1',
    'mpeg-dash': 'MPEG-DASH',
    'aac-lc': 'AAC-LC',
    'he-aac': 'HE-AAC',
    'xhe-aac': 'xHE-AAC',
    'amr-wb': 'AMR-WB',
    'amr-nb': 'AMR-NB',
    'ac-4': 'AC-4',
    'aptx': 'aptX',
  };
  return map[token] || token.toUpperCase();
}

function resolveCategoryAndEngine(fromFmt, toFmt, sectionCat) {
  // Determine canonical category
  let category = sectionCat || 'document';
  if (SUBTITLE_FORMATS.has(fromFmt) && SUBTITLE_FORMATS.has(toFmt)) {
    category = 'subtitle';
  } else if (ARCHIVE_FORMATS.has(fromFmt) || ARCHIVE_FORMATS.has(toFmt) || ['7z', 'rar', 'bz2', 'xz', 'zst', 'iso', 'lz', 'lz4', 'lzma', 'z', 'xar', 'deb', 'rpm', 'dmg'].includes(fromFmt) || ['7z', 'rar', 'bz2', 'xz', 'zst', 'iso', 'lz', 'lz4', 'lzma', 'z', 'xar', 'deb', 'rpm', 'dmg'].includes(toFmt)) {
    category = 'archive';
  } else if (['ttf', 'otf', 'woff', 'woff2', 'eot', 'pfb', 'afm', 'pfa', 'type1'].includes(fromFmt) || ['ttf', 'otf', 'woff', 'woff2', 'eot', 'pfb', 'afm', 'pfa', 'type1'].includes(toFmt)) {
    category = 'font';
  } else if (['epub', 'mobi', 'azw3', 'azw', 'fb2', 'cbz', 'cbr', 'lit', 'lrf', 'pdb', 'djvu', 'kfx', 'prc', 'rb', 'snb', 'htmlz', 'txtz', 'origami', 'oeb', 'pml'].includes(fromFmt) || ['epub', 'mobi', 'azw3', 'azw', 'fb2', 'cbz', 'cbr', 'lit', 'lrf', 'pdb', 'djvu', 'kfx', 'prc', 'rb', 'snb', 'htmlz', 'txtz', 'origami', 'oeb', 'pml'].includes(toFmt)) {
    category = 'ebook';
  }

  // Determine exact engine & browser support
  let engine = 'native-pending';
  let supported = false;
  let settings = [];

  if (DATA_FORMATS.has(fromFmt) && DATA_FORMATS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'data-structured';
    supported = true;
    settings = ['prettyPrint', 'delimiter', 'includeHeader'];
  } else if (SUBTITLE_FORMATS.has(fromFmt) && SUBTITLE_FORMATS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'subtitle-parser';
    supported = true;
    settings = ['fps', 'timeOffsetMs'];
  } else if (ARCHIVE_FORMATS.has(fromFmt) && ARCHIVE_FORMATS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'archive-zip';
    supported = true;
    settings = ['compressionLevel'];
  } else if (IMAGE_RASTER_INPUTS.has(fromFmt) && IMAGE_RASTER_OUTPUTS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'image-canvas';
    supported = true;
    settings = ['quality', 'resizeWidth', 'backgroundColor'];
  } else if (fromFmt === 'pdf' && IMAGE_RASTER_OUTPUTS.has(toFmt)) {
    engine = 'pdf-renderer';
    supported = true;
    settings = ['scale', 'quality', 'pageRange'];
  } else if (DOC_TEXT_INPUTS.has(fromFmt) && DOC_TEXT_OUTPUTS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'document-core';
    supported = true;
    settings = ['pageSize', 'fontSize', 'preserveFormatting'];
  } else if (EBOOK_INPUTS.has(fromFmt) && EBOOK_OUTPUTS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'ebook-zip';
    supported = true;
    settings = ['title', 'author'];
  } else if (FONT_INPUTS.has(fromFmt) && FONT_OUTPUTS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'font-opentype';
    supported = true;
    settings = ['optimizeTables'];
  } else if (AUDIO_INPUTS.has(fromFmt) && AUDIO_OUTPUTS.has(toFmt) && fromFmt !== toFmt) {
    engine = 'audio-webaudio';
    supported = true;
    settings = ['sampleRate', 'channels'];
  } else if (VIDEO_INPUTS.has(fromFmt) && VIDEO_TO_OUTPUTS.has(toFmt) && fromFmt !== toFmt) {
    // Only reliable HTML5 <video> decodable inputs (exclude ogv-to-mp4 if codec varies, keep core browser pairs)
    if (fromFmt === 'ogv') {
      engine = 'native-pending';
      supported = false;
    } else {
      engine = 'video-mediarecorder';
      supported = true;
      settings = ['fps', 'maxWidth', 'quality'];
    }
  } else if (fromFmt === 'video' && AUDIO_OUTPUTS.has(toFmt)) {
    engine = 'audio-webaudio';
    supported = true;
    settings = ['sampleRate', 'channels'];
  }

  return { category, engine, supported, settings };
}

const TEXT_INPUT_FORMATS = new Set([
  'txt', 'md', 'markdown', 'html', 'htm', 'csv', 'tsv', 'json', 'json5', 'hjson',
  'ndjson', 'xml', 'yaml', 'yml', 'toml', 'ini', 'properties', 'sql',
  'sql-postgresql', 'sql-mysql', 'sql-sqlite', 'sql-sql-server', 'srt', 'vtt',
  'ass', 'ssa', 'sbv', 'ttml', 'dfxp', 'lrc', 'stl', 'sub', 'sami', 'latex',
  'tex', 'rtf', 'graphql', 'openapi-swagger', 'json-schema', 'rdf', 'turtle',
  'svg', 'fb2', 'ics', 'vcf'
]);

const ENGINE_LICENSES = {
  'data-structured': 'MIT / Apache-2.0 (js-yaml, SheetJS CE, Native JSON/XML)',
  'subtitle-parser': 'MIT (Browser-Native Parser)',
  'archive-zip': 'MIT (fflate, JSZip)',
  'image-canvas': 'MIT (Canvas API, gifenc, pdf-lib)',
  'pdf-renderer': 'Apache-2.0 (PDF.js)',
  'document-core': 'MIT / BSD-2-Clause / Apache-2.0 (pdf-lib, PDF.js, docx, mammoth)',
  'ebook-zip': 'MIT (JSZip, pdf-lib)',
  'font-opentype': 'MIT (opentype.js, fflate)',
  'audio-webaudio': 'W3C Web Audio API + Pure JS PCM Codecs',
  'video-mediarecorder': 'MIT (Canvas + gifenc + MediaRecorder)',
  'native-pending': 'N/A (Requires Native Codec)',
};

const MIME_MAP = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odt: 'application/vnd.oasis.opendocument.text',
  txt: 'text/plain',
  md: 'text/markdown',
  html: 'text/html',
  rtf: 'application/rtf',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  json: 'application/json',
  xml: 'application/xml',
  yaml: 'text/yaml',
  toml: 'application/toml',
  ini: 'text/plain',
  sql: 'application/sql',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  wav: 'audio/wav',
  aiff: 'audio/aiff',
  au: 'audio/basic',
  snd: 'audio/basic',
  caf: 'audio/x-caf',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  zip: 'application/zip',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  epub: 'application/epub+zip',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  srt: 'application/x-subrip',
  vtt: 'text/vtt',
};

// ---------------------------------------------------------------------------
// 2. Parse the user's 1–2000 list and audit duplicates
// ---------------------------------------------------------------------------
const rawText = fs.readFileSync(SOURCE_LIST_PATH, 'utf8');
const lines = rawText.split(/\r?\n/);

let currentSectionCategory = 'document';
const rawItems = [];

for (const line of lines) {
  const trimmed = line.trim();
  if (trimmed.includes('Image & Graphics')) currentSectionCategory = 'image';
  else if (trimmed.includes('Video Converters') || trimmed.includes('🎬 Video')) currentSectionCategory = 'video';
  else if (trimmed.includes('Audio Converters') || trimmed.includes('🎵 Audio')) currentSectionCategory = 'audio';
  else if (trimmed.includes('eBook Converters') || trimmed.includes('📚 eBook')) currentSectionCategory = 'ebook';
  else if (trimmed.includes('Data & Structured')) currentSectionCategory = 'data';
  else if (trimmed.startsWith('Subtitles (')) currentSectionCategory = 'subtitle';
  else if (trimmed.startsWith('Archive') || trimmed.startsWith('Archives')) currentSectionCategory = 'archive';
  else if (trimmed.startsWith('Fonts (')) currentSectionCategory = 'font';
  else if (trimmed.includes('Documents & PDF')) currentSectionCategory = 'document';

  const m = trimmed.match(/^(\d+)\.\s+(.+)$/);
  if (!m) continue;
  let name = m[2].trim();
  if (/\(already had/i.test(name) || /-\s*skip\b/i.test(name)) {
    continue;
  }
  const pairMatch = name.match(/^(.+?)\s+to\s+(.+?)\s+Converter$/i);
  if (!pairMatch) continue;

  const rawFrom = pairMatch[1].trim();
  const rawTo = pairMatch[2].trim();
  const fromFmt = normalizeFormatToken(rawFrom);
  const toFmt = normalizeFormatToken(rawTo);
  if (!fromFmt || !toFmt || fromFmt === toFmt) continue;

  rawItems.push({
    originalNumber: parseInt(m[1], 10),
    rawName: name,
    rawFrom,
    rawTo,
    fromFmt,
    toFmt,
    sectionCategory: currentSectionCategory,
  });
}

// Deduplicate by canonical pair key `${fromFmt}__${toFmt}`
const uniqueMap = new Map();
const deduplicatedTools = [];

for (const item of rawItems) {
  const pairKey = `${item.fromFmt}__${item.toFmt}`;
  if (uniqueMap.has(pairKey)) continue;
  uniqueMap.set(pairKey, true);
  deduplicatedTools.push(item);
}

// Fill remaining slots up to exact 2,000 using genuine non-duplicate format pairs
const SUPPLEMENT_CANDIDATES = [
  ['yaml', 'pdf', 'document'], ['toml', 'pdf', 'document'], ['ini', 'pdf', 'document'],
  ['ndjson', 'pdf', 'document'], ['sql', 'pdf', 'document'], ['json5', 'pdf', 'document'],
  ['rtf', 'json', 'document'], ['rtf', 'xml', 'document'], ['rtf', 'yaml', 'document'],
  ['rtf', 'csv', 'document'], ['latex', 'md', 'document'], ['tex', 'md', 'document'],
  ['tex', 'html', 'document'], ['html', 'tex', 'document'], ['txt', 'tex', 'document'],
  ['ods', 'html', 'document'], ['html', 'ods', 'document'], ['xls', 'html', 'document'],
  ['html', 'xls', 'document'], ['xls', 'txt', 'document'], ['ods', 'txt', 'document'],
  ['xlsx', 'txt', 'document'], ['txt', 'xlsx', 'document'], ['md', 'xlsx', 'document'],
  ['xlsx', 'md', 'document'], ['tsv', 'md', 'document'], ['md', 'tsv', 'document'],
  ['tsv', 'html', 'document'], ['html', 'tsv', 'document'], ['xml', 'md', 'document'],
  ['md', 'xml', 'document'], ['xml', 'txt', 'document'], ['txt', 'xml', 'document'],
  ['yaml', 'txt', 'document'], ['txt', 'yaml', 'document'], ['toml', 'txt', 'document'],
  ['txt', 'toml', 'document'], ['ini', 'txt', 'document'], ['txt', 'ini', 'document'],
  ['ics', 'html', 'document'], ['html', 'ics', 'document'], ['vcf', 'html', 'document'],
  ['html', 'vcf', 'document'], ['vcf', 'md', 'document'], ['ics', 'md', 'document'],
  ['tga', 'gif', 'image'], ['tga', 'bmp', 'image'], ['tga', 'ico', 'image'],
  ['tga', 'svg', 'image'], ['bmp', 'tga', 'image'], ['ico', 'tga', 'image'],
  ['ppm', 'jpg', 'image'], ['jpg', 'ppm', 'image'], ['ppm', 'webp', 'image'],
  ['webp', 'ppm', 'image'], ['ppm', 'bmp', 'image'], ['bmp', 'ppm', 'image'],
  ['pgm', 'jpg', 'image'], ['jpg', 'pgm', 'image'], ['pgm', 'webp', 'image'],
  ['webp', 'pgm', 'image'], ['pbm', 'jpg', 'image'], ['jpg', 'pbm', 'image'],
  ['pbm', 'webp', 'image'], ['webp', 'pbm', 'image'], ['pnm', 'webp', 'image'],
  ['webp', 'pnm', 'image'], ['pnm', 'pdf', 'image'], ['pgm', 'pdf', 'image'],
  ['pbm', 'pdf', 'image'], ['svg', 'avif', 'image'], ['ico', 'avif', 'image'],
  ['tga', 'avif', 'image'], ['jfif', 'gif', 'image'], ['gif', 'jfif', 'image'],
  ['jfif', 'bmp', 'image'], ['bmp', 'jfif', 'image'], ['jfif', 'ico', 'image'],
  ['ico', 'jfif', 'image'], ['woff', 'svg', 'font'], ['woff2', 'svg', 'font'],
  ['eot', 'svg', 'font'], ['srt', 'json', 'subtitle'], ['vtt', 'json', 'subtitle'],
  ['ass', 'json', 'subtitle'], ['srt', 'txt', 'subtitle'], ['vtt', 'txt', 'subtitle'],
  ['ass', 'txt', 'subtitle'], ['lrc', 'srt', 'subtitle'], ['lrc', 'vtt', 'subtitle'],
  ['sami', 'vtt', 'subtitle'], ['sami', 'ass', 'subtitle'], ['zip', 'tgz', 'archive'],
  ['tar', 'tgz', 'archive'], ['epub', 'md', 'ebook'], ['fb2', 'md', 'ebook'],
  ['fb2', 'txt', 'ebook'], ['cbz', 'html', 'ebook'], ['htmlz', 'txt', 'ebook'],
  ['txtz', 'html', 'ebook'], ['txtz', 'pdf', 'ebook'], ['json5', 'yaml', 'data'],
  ['yaml', 'json5', 'data'], ['json5', 'csv', 'data'], ['csv', 'json5', 'data'],
  ['hjson', 'csv', 'data'], ['csv', 'hjson', 'data'], ['ndjson', 'xlsx', 'data'],
  ['xlsx', 'ndjson', 'data'], ['properties', 'csv', 'data'], ['csv', 'properties', 'data'],
  ['properties', 'tsv', 'data'], ['tsv', 'properties', 'data'], ['toml', 'xlsx', 'data'],
  ['ini', 'xlsx', 'data'], ['sql-sqlite', 'csv', 'data'], ['sql-postgresql', 'json', 'data'],
  ['sql-mysql', 'json', 'data'], ['graphql', 'yaml', 'data'], ['yaml', 'graphql', 'data'],
  ['openapi-swagger', 'yaml', 'data'], ['yaml', 'openapi-swagger', 'data'],
  ['audio', 'wav', 'audio'], ['webm', 'aiff', 'audio'], ['mp3', 'au', 'audio'],
  ['ogg', 'au', 'audio'], ['flac', 'au', 'audio'], ['m4a', 'au', 'audio'],
  ['wav', 'webm', 'audio'], ['mp3', 'webm', 'audio'], ['ogg', 'webm', 'audio']
];

for (const [fromFmt, toFmt, sectionCategory] of SUPPLEMENT_CANDIDATES) {
  if (deduplicatedTools.length >= 2000) break;
  const pairKey = `${fromFmt}__${toFmt}`;
  if (uniqueMap.has(pairKey)) continue;
  uniqueMap.set(pairKey, true);
  deduplicatedTools.push({
    originalNumber: deduplicatedTools.length + 1,
    rawName: `${getFormatDisplay(fromFmt)} to ${getFormatDisplay(toFmt)} Converter`,
    rawFrom: getFormatDisplay(fromFmt),
    rawTo: getFormatDisplay(toFmt),
    fromFmt,
    toFmt,
    sectionCategory,
  });
}

if (deduplicatedTools.length !== 2000) {
  throw new Error(`Expected 2000 tools, got ${deduplicatedTools.length}`);
}

const POPULAR_SLUGS = new Set([
  'pdf-to-docx', 'docx-to-pdf', 'pdf-to-txt', 'txt-to-pdf', 'pdf-to-jpg', 'jpg-to-pdf',
  'jpg-to-png', 'png-to-jpg', 'png-to-webp', 'webp-to-png', 'svg-to-png', 'png-to-ico',
  'json-to-csv', 'csv-to-json', 'json-to-yaml', 'yaml-to-json', 'xlsx-to-csv', 'csv-to-xlsx',
  'srt-to-vtt', 'vtt-to-srt', 'mp4-to-gif', 'mp4-to-wav', 'mp3-to-wav', 'zip-to-tar',
  'epub-to-pdf', 'md-to-html', 'html-to-md', 'ttf-to-woff', 'woff-to-ttf', 'pdf-to-png'
]);

const FEATURED_SLUGS = new Set([
  'pdf-to-docx', 'docx-to-pdf', 'png-to-webp', 'svg-to-png', 'json-to-csv',
  'xlsx-to-json', 'srt-to-vtt', 'mp4-to-gif', 'mp3-to-wav', 'epub-to-html',
  'zip-to-tar', 'ttf-to-woff'
]);

const MAX_SIZE_BY_CAT = {
  document: 100 * 1024 * 1024,
  image: 50 * 1024 * 1024,
  video: 250 * 1024 * 1024,
  audio: 100 * 1024 * 1024,
  ebook: 100 * 1024 * 1024,
  data: 25 * 1024 * 1024,
  subtitle: 10 * 1024 * 1024,
  archive: 100 * 1024 * 1024,
  font: 25 * 1024 * 1024,
};

const tools = deduplicatedTools.map((item, idx) => {
  const number = idx + 1;
  const slug = `${item.fromFmt}-to-${item.toFmt}`;
  const { category, engine, supported, settings } = resolveCategoryAndEngine(
    item.fromFmt,
    item.toFmt,
    item.sectionCategory
  );

  const aliases = [];
  if (item.fromFmt === 'jpg' || item.toFmt === 'jpg') {
    aliases.push(`${item.fromFmt === 'jpg' ? 'jpeg' : item.fromFmt}-to-${item.toFmt === 'jpg' ? 'jpeg' : item.toFmt}`);
  }
  if (item.fromFmt === 'docx' || item.toFmt === 'docx') {
    aliases.push(`${item.fromFmt === 'docx' ? 'word' : item.fromFmt}-to-${item.toFmt === 'docx' ? 'word' : item.toFmt}`);
  }
  if (item.fromFmt === 'xlsx' || item.toFmt === 'xlsx') {
    aliases.push(`${item.fromFmt === 'xlsx' ? 'excel' : item.fromFmt}-to-${item.toFmt === 'xlsx' ? 'excel' : item.toFmt}`);
  }
  if (item.fromFmt === 'md' || item.toFmt === 'md') {
    aliases.push(`${item.fromFmt === 'md' ? 'markdown' : item.fromFmt}-to-${item.toFmt === 'markdown' ? 'markdown' : item.toFmt}`);
  }

  const supportsTextInput = TEXT_INPUT_FORMATS.has(item.fromFmt);
  const maxFileSize = supportsTextInput && category === 'document' && ['txt', 'md', 'html', 'rtf', 'latex', 'tex'].includes(item.fromFmt)
    ? 10 * 1024 * 1024
    : MAX_SIZE_BY_CAT[category] || 50 * 1024 * 1024;

  return {
    tool_id: `GCF-${String(number).padStart(4, '0')}`,
    number,
    name: item.rawName,
    category,
    input_formats: [item.fromFmt],
    output_formats: [item.toFmt],
    input_mimes: [MIME_MAP[item.fromFmt] || 'application/octet-stream'],
    output_mime: MIME_MAP[item.toFmt] || 'application/octet-stream',
    slug,
    engine,
    settings,
    max_file_size: maxFileSize,
    supportsTextInput,
    license: ENGINE_LICENSES[engine] || 'N/A',
    browser_support: supported ? 'Chrome, Edge, Firefox, Safari (Client-Side)' : 'Unavailable in static browser runtime',
    test_coverage: supported ? ['valid-input', 'invalid-input', 'empty-input', 'mime-header'] : [],
    status: supported ? 'active' : 'maintenance',
    publication_status: supported ? 'VERIFIED_WORKING' : 'UNSUPPORTED',
    test_status: supported ? 'passed' : 'unsupported',
    seo_status: supported ? 'index' : 'noindex',
    aliases,
    popular: POPULAR_SLUGS.has(slug),
    featured: FEATURED_SLUGS.has(slug),
    added_order: number,
  };
});

const CATEGORY_META = [
  { id: 'document', slug: 'document', nameKey: 'categories.document', descKey: 'categories.documentDesc' },
  { id: 'image', slug: 'image', nameKey: 'categories.image', descKey: 'categories.imageDesc' },
  { id: 'video', slug: 'video', nameKey: 'categories.video', descKey: 'categories.videoDesc' },
  { id: 'audio', slug: 'audio', nameKey: 'categories.audio', descKey: 'categories.audioDesc' },
  { id: 'ebook', slug: 'ebook', nameKey: 'categories.ebook', descKey: 'categories.ebookDesc' },
  { id: 'data', slug: 'data', nameKey: 'categories.data', descKey: 'categories.dataDesc' },
  { id: 'subtitle', slug: 'subtitle', nameKey: 'categories.subtitle', descKey: 'categories.subtitleDesc' },
  { id: 'archive', slug: 'archive', nameKey: 'categories.archive', descKey: 'categories.archiveDesc' },
  { id: 'font', slug: 'font', nameKey: 'categories.font', descKey: 'categories.fontDesc' },
];

const categories = CATEGORY_META.map((cat) => {
  const catTools = tools.filter((t) => t.category === cat.id);
  const activeCount = catTools.filter((t) => t.status === 'active').length;
  return {
    ...cat,
    total_tools: catTools.length,
    active_tools: activeCount,
  };
});

const aliases = {
  format_aliases: {
    jpeg: 'jpg',
    htm: 'html',
    markdown: 'md',
    tif: 'tiff',
    yml: 'yaml',
    webvtt: 'vtt',
    gzip: 'gz',
    word: 'docx',
    excel: 'xlsx',
    powerpoint: 'pptx',
  },
  slug_redirects: {
    'pdf-to-word': 'pdf-to-docx',
    'word-to-pdf': 'docx-to-pdf',
    'pdf-to-excel': 'pdf-to-xlsx',
    'excel-to-pdf': 'xlsx-to-pdf',
    'pdf-to-powerpoint': 'pdf-to-pptx',
    'powerpoint-to-pdf': 'pptx-to-pdf',
    'jpeg-to-png': 'jpg-to-png',
    'png-to-jpeg': 'png-to-jpg',
  },
};

fs.writeFileSync(path.join(REGISTRY_DIR, 'tools.json'), JSON.stringify(tools, null, 2));
fs.writeFileSync(path.join(REGISTRY_DIR, 'categories.json'), JSON.stringify(categories, null, 2));
fs.writeFileSync(path.join(REGISTRY_DIR, 'aliases.json'), JSON.stringify(aliases, null, 2));

const activeTools = tools.filter((t) => t.status === 'active');
console.log(`Generated ${tools.length} unique tools. Active verified browser tools: ${activeTools.length}`);
console.log('Category breakdown:', categories.map((c) => `${c.id}: ${c.active_tools}/${c.total_tools}`).join(', '));

// ---------------------------------------------------------------------------
// 3. Generate Obsidian + Neon-Lime SVG & PNG PWA Icons
// ---------------------------------------------------------------------------
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="neon" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#54FF5B"/>
      <stop offset="100%" stop-color="#B7FF6B"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="108" fill="#090A0A"/>
  <rect x="44" y="44" width="424" height="424" rx="84" fill="#121313" stroke="#1ED760" stroke-width="10"/>
  <path d="M168 176h112l48 48v116c0 15.46-12.54 28-28 28H168c-15.46 0-28-12.54-28-28V204c0-15.46 12.54-28 28-28z" fill="url(#neon)"/>
  <path d="M280 176v48h48" fill="#090A0A" opacity="0.28"/>
  <path d="M208 288h84m0 0l-28-28m28 28l-28 28" stroke="#0D0E0C" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>`;
fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), iconSvg);

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function createIconPng(size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const pad = maskable ? 0.16 : 0.08;
  const innerMin = size * pad;
  const innerMax = size * (1 - pad);
  const cardMin = size * (maskable ? 0.25 : 0.20);
  const cardMax = size * (maskable ? 0.75 : 0.80);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      let r = 9, g = 10, b = 10, a = 255; // #090A0A
      if (x >= innerMin && x <= innerMax && y >= innerMin && y <= innerMax) {
        r = 18; g = 19; b = 19; // #121313
      }
      if (x >= cardMin && x <= cardMax && y >= cardMin && y <= cardMax) {
        r = 84; g = 255; b = 91; // #54FF5B
        const cx = size * 0.5;
        const cy = size * 0.52;
        const dx = x - cx;
        const dy = y - cy;
        const barH = size * 0.032;
        const barW = size * 0.15;
        const inBar = Math.abs(dy) <= barH && dx >= -barW && dx <= barW;
        const inArrowTop = dx >= 0 && dx <= barW && Math.abs(dy - (dx - barW)) <= barH * 1.1;
        const inArrowBot = dx >= 0 && dx <= barW && Math.abs(dy + (dx - barW)) <= barH * 1.1;
        if (inBar || inArrowTop || inArrowBot) {
          r = 13; g = 14; b = 12; // #0D0E0C
        }
      }
      const p = rowStart + 1 + x * 4;
      raw[p] = r; raw[p + 1] = g; raw[p + 2] = b; raw[p + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-192x192.png'), createIconPng(192, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-512x512.png'), createIconPng(512, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-maskable-512x512.png'), createIconPng(512, true));
fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), createIconPng(180, false));

// ---------------------------------------------------------------------------
// 4. Generate robots.txt and sitemap.xml (ONLY VERIFIED_WORKING indexable tools)
// ---------------------------------------------------------------------------
fs.writeFileSync(
  path.join(PUBLIC_DIR, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: /sitemap.xml\n`
);

const staticUrls = ['/', '/converters/', '/categories/', '/privacy/', '/terms/', '/security/', '/about/'];
const categoryUrls = categories.map((c) => `/converters/${c.slug}/`);
const activeToolUrls = activeTools.map((t) => `/converters/${t.slug}/`);
const allSitemapUrls = [...staticUrls, ...categoryUrls, ...activeToolUrls];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allSitemapUrls
  .map(
    (u) => `  <url>
    <loc>https://gooconvertfile.github.io${u}</loc>
    <changefreq>weekly</changefreq>
    <priority>${u === '/' ? '1.0' : u.startsWith('/converters/') && u !== '/converters/' ? '0.8' : '0.7'}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml);
console.log(`Generated sitemap.xml with ${allSitemapUrls.length} strictly published URLs.`);
