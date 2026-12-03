import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  getAllTools,
  getCategoriesWithLiveCounts,
  getCategoryPermalink,
  getPublicationAuditSummary,
  getPublishedTools,
  getToolPermalink,
  isToolPublished,
  resolveToolBySlug,
  searchTools,
} from '../src/services/registryService';
import {
  MONETAG_CONFIG,
  MONETAG_DIRECT_LINKS,
  canTriggerSponsoredAction,
  getMonetagSlotUrl,
} from '../src/config/monetag';

const ALL_21_PDF_SUITE_SLUGS = [
  'compress-pdf',
  'pdf-to-docx',
  'merge-pdf',
  'pdf-to-pptx',
  'pdf-to-xlsx',
  'docx-to-pdf',
  'pptx-to-pdf',
  'xlsx-to-pdf',
  'edit-pdf',
  'images-to-pdf',
  'pdf-to-jpg',
  'pdf-to-png',
  'split-pdf',
  'sign-pdf',
  'rotate-pdf',
  'extract-pdf',
  'freehand-drawing-pdf',
  'add-shapes-arrows-pdf',
  'add-images-pdf',
  'protect-pdf',
  'official-forms-pdf',
];

describe('Registry Integrity & Publication Audit', () => {
  it('verifies 2,013 tools exist (2,000 original + 13 PDF Suite) and only VERIFIED_WORKING tools are published', () => {
    const summary = getPublicationAuditSummary();
    expect(summary.totalRegistered).toBe(2013);
    expect(summary.publishedVerified).toBe(621);
    expect(summary.publishedVerified + summary.excludedUnsupported).toBe(2013);
    expect(summary.textCapablePublished).toBeGreaterThan(100);
  });

  it('verifies all 21 PDF Power Suite tools and their aliases resolve & are published in sitemap.xml', () => {
    const sitemapPath = path.resolve(process.cwd(), 'public/sitemap.xml');
    const sitemap = fs.readFileSync(sitemapPath, 'utf8');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

    for (const slug of ALL_21_PDF_SUITE_SLUGS) {
      const tool = resolveToolBySlug(slug);
      expect(tool, `Missing tool for slug ${slug}`).not.toBeNull();
      expect(isToolPublished(tool!), `Tool ${slug} must be active VERIFIED_WORKING`).toBe(true);
      expect(getToolPermalink(tool!)).toBe(`/converters/${slug}/`);
      expect(locs.some((u) => u.endsWith(`/converters/${slug}/`)), `${slug} missing from sitemap.xml`).toBe(true);
    }

    // Check critical screenshot URL aliases redirect cleanly
    expect(resolveToolBySlug('merge-pdfs')?.slug).toBe('merge-pdf');
    expect(resolveToolBySlug('pdf-to-powerpoint')?.slug).toBe('pdf-to-pptx');
    expect(resolveToolBySlug('powerpoint-to-pdf')?.slug).toBe('pptx-to-pdf');
    expect(resolveToolBySlug('edit-pdf-online')?.slug).toBe('edit-pdf');
    expect(resolveToolBySlug('official-forms')?.slug).toBe('official-forms-pdf');
    expect(resolveToolBySlug('convert-pdf-to-word')?.slug).toBe('pdf-to-docx');
    expect(resolveToolBySlug('freehand-draw-pdf')?.slug).toBe('freehand-drawing-pdf');
    expect(resolveToolBySlug('shapes-arrows-pdf')?.slug).toBe('add-shapes-arrows-pdf');
    expect(resolveToolBySlug('add-images-to-pdf')?.slug).toBe('add-images-pdf');
  });

  it('generates clean /converters/ permalinks and excludes UNSUPPORTED tools from sitemap.xml', () => {
    const tool = resolveToolBySlug('txt-to-pdf');
    expect(tool).not.toBeNull();
    expect(isToolPublished(tool!)).toBe(true);
    expect(tool?.supportsTextInput).toBe(true);
    expect(getToolPermalink(tool!)).toBe('/converters/txt-to-pdf/');
    expect(getCategoryPermalink('document')).toBe('/converters/document/');

    const published = getPublishedTools();
    expect(published.every((t) => t.publication_status === 'VERIFIED_WORKING')).toBe(true);

    const activeResults = searchTools('', { activeOnly: true });
    expect(activeResults.length).toBe(published.length);

    const sitemapPath = path.resolve(process.cwd(), 'public/sitemap.xml');
    const sitemap = fs.readFileSync(sitemapPath, 'utf8');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

    const unsupportedTool = getAllTools().find((t) => t.publication_status === 'UNSUPPORTED');
    expect(unsupportedTool).toBeDefined();
    expect(isToolPublished(unsupportedTool!)).toBe(false);
    expect(locs.some((u) => u.includes(`/${unsupportedTool!.slug}/`))).toBe(false);
  });

  it('maintains live category counts summing to 2,013 total tools', () => {
    const cats = getCategoriesWithLiveCounts();
    const total = cats.reduce((acc, c) => acc + c.total_tools, 0);
    expect(total).toBe(2013);
  });
});

describe('Monetag 4-Slot Active Configuration', () => {
  it('preserves all 4 Monetag direct links and non-blocking session caps', () => {
    expect(MONETAG_DIRECT_LINKS).toEqual([
      'https://uplcm.com/4/12282219',
      'https://uplcm.com/4/10649566',
      'https://uplcm.com/4/10649860',
      'https://uplcm.com/4/10645051',
    ]);
    expect(getMonetagSlotUrl('firstClickDirectLink')).toBe('https://uplcm.com/4/12282219');
    expect(getMonetagSlotUrl('downloadDirectLink')).toBe('https://uplcm.com/4/10649566');
    expect(getMonetagSlotUrl('conversionCompleteDirectLink')).toBe('https://uplcm.com/4/10649860');
    expect(getMonetagSlotUrl('stickyBannerDirectLink')).toBe('https://uplcm.com/4/10645051');
    expect(MONETAG_CONFIG.maxOpensPerSession).toBeGreaterThanOrEqual(4);
    expect(typeof canTriggerSponsoredAction()).toBe('boolean');
  });
});
