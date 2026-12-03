import fs from 'fs';
import path from 'path';

const root = process.cwd();

function fail(msg) {
  console.error('AUDIT FAIL:', msg);
  process.exit(1);
}

function flattenKeys(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenKeys(v, p));
    } else {
      out[p] = v;
    }
  }
  return out;
}

// 1. Validate Master 2,013-Tool Registry (2,000 original pair converters + 13 PDF Suite tools)
const tools = JSON.parse(fs.readFileSync(path.join(root, 'src/registry/tools.json'), 'utf8'));
const categories = JSON.parse(fs.readFileSync(path.join(root, 'src/registry/categories.json'), 'utf8'));

if (!Array.isArray(tools) || tools.length !== 2013) {
  fail(`Expected 2013 tools (2000 original + 13 PDF Suite), found ${tools.length}`);
}

const seenIds = new Set();
const seenSlugs = new Set();
const seenPairs = new Set();
let activeCount = 0;

for (let i = 0; i < tools.length; i++) {
  const t = tools[i];
  if (t.number !== i + 1) fail(`Sequential number mismatch at index ${i}: got ${t.number}`);
  if (seenIds.has(t.tool_id)) fail(`Duplicate tool_id: ${t.tool_id}`);
  if (seenSlugs.has(t.slug)) fail(`Duplicate slug: ${t.slug}`);
  if (t.engine !== 'pdf-suite') {
    const pair = `${t.input_formats[0]}->${t.output_formats[0]}`;
    if (seenPairs.has(pair)) fail(`Duplicate format pair: ${pair}`);
    seenPairs.add(pair);
  }
  seenIds.add(t.tool_id);
  seenSlugs.add(t.slug);

  if (t.status === 'active') {
    activeCount++;
    if (t.seo_status !== 'index') fail(`Active tool ${t.slug} must have seo_status=index`);
    if (t.engine === 'native-pending') fail(`Active tool ${t.slug} has native-pending engine`);
    if (t.publication_status !== 'VERIFIED_WORKING') {
      fail(`Active tool ${t.slug} must have publication_status=VERIFIED_WORKING`);
    }
    if (!t.license) fail(`Active tool ${t.slug} missing license metadata`);
  } else {
    if (t.seo_status !== 'noindex') fail(`Non-active tool ${t.slug} must have seo_status=noindex`);
  }
}

const catSum = categories.reduce((s, c) => s + c.total_tools, 0);
if (catSum !== 2013) {
  fail(`Category totals sum to ${catSum}, expected 2013`);
}

// 2. Validate 50 Languages & RTL/LTR
const langListSrc = fs.readFileSync(path.join(root, 'src/i18n/language-list.ts'), 'utf8');
const codeMatches = [...langListSrc.matchAll(/code:\s*'([^']+)'/g)].map((m) => m[1]);
if (codeMatches.length !== 50) {
  fail(`Expected 50 languages in language-list.ts, found ${codeMatches.length}`);
}

const expectedRtl = ['ar', 'ur', 'fa', 'arz', 'sd'];
for (const rtlCode of expectedRtl) {
  const rx = new RegExp(`code:\\s*'${rtlCode}'[\\s\\S]*?direction:\\s*'rtl'`);
  if (!rx.test(langListSrc)) fail(`Expected RTL direction for ${rtlCode}`);
}

const enDict = flattenKeys(JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/locales/en.json'), 'utf8')));
const enKeys = Object.keys(enDict);

for (const code of codeMatches) {
  const locPath = path.join(root, `src/i18n/locales/${code}.json`);
  if (!fs.existsSync(locPath)) fail(`Missing locale JSON file for ${code}`);
  const dict = flattenKeys(JSON.parse(fs.readFileSync(locPath, 'utf8')));
  for (const key of enKeys) {
    if (!(key in dict) || typeof dict[key] !== 'string' || dict[key].trim().length === 0) {
      fail(`Locale ${code} missing or empty key: ${key}`);
    }
  }
}

// 3. Validate Sitemap Integrity (/converters/ permalinks, VERIFIED_WORKING only)
const sitemap = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const tool of tools) {
  const url = `/converters/${tool.slug}/`;
  const present = sitemapUrls.some((u) => u.endsWith(url));
  if (tool.status === 'active' && !present) {
    fail(`Active tool missing from sitemap.xml: ${url}`);
  }
  if (tool.status !== 'active' && present) {
    fail(`Non-active tool erroneously included in sitemap.xml: ${url}`);
  }
}

// 4. Validate No Hardcoded Passwords
const adminSrc = fs.readFileSync(path.join(root, 'src/pages/Admin/AdminDashboardPage.tsx'), 'utf8');
if (/admin123|password123|secret123/i.test(adminSrc)) {
  fail('Detected hardcoded default credential in AdminDashboardPage.tsx');
}

const textCapableCount = tools.filter((t) => t.status === 'active' && t.supportsTextInput).length;
console.log(`AUDIT PASSED:`);
console.log(`- Tools: ${tools.length} unique (${activeCount} VERIFIED_WORKING active, ${tools.length - activeCount} maintenance/noindex, ${textCapableCount} text-capable)`);
console.log(`- Categories: ${categories.length} summing to ${catSum}`);
console.log(`- Locales: ${codeMatches.length} complete files x ${enKeys.length} keys (RTL verified for ${expectedRtl.join(', ')})`);
console.log(`- Sitemap: ${sitemapUrls.length} strictly indexable URLs`);
