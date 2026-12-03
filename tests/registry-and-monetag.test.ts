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
import { MONETAG_CONFIG, canTriggerSponsoredAction } from '../src/config/monetag';

describe('Registry Integrity & Publication Audit', () => {
  it('verifies exactly 2,000 tools exist and only VERIFIED_WORKING tools are published', () => {
    const summary = getPublicationAuditSummary();
    expect(summary.totalRegistered).toBe(2000);
    expect(summary.publishedVerified).toBeGreaterThan(500);
    expect(summary.publishedVerified + summary.excludedUnsupported).toBe(2000);
    expect(summary.textCapablePublished).toBeGreaterThan(100);
  });

  it('generates clean /converters/ permalinks for verified tools and categories', () => {
    const tool = resolveToolBySlug('txt-to-pdf');
    expect(tool).not.toBeNull();
    expect(isToolPublished(tool!)).toBe(true);
    expect(tool?.supportsTextInput).toBe(true);
    expect(getToolPermalink(tool!)).toBe('/converters/txt-to-pdf/');
    expect(getCategoryPermalink('document')).toBe('/converters/document/');
  });

  it('excludes UNSUPPORTED tools from public published search and sitemap.xml', () => {
    const published = getPublishedTools();
    expect(published.every((t) => t.publication_status === 'VERIFIED_WORKING')).toBe(true);

    const activeResults = searchTools('', { activeOnly: true });
    expect(activeResults.length).toBe(published.length);

    const sitemapPath = path.resolve(process.cwd(), 'public/sitemap.xml');
    const sitemap = fs.readFileSync(sitemapPath, 'utf8');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

    // Check sample unsupported tool is NOT in sitemap.xml
    const unsupportedTool = getAllTools().find((t) => t.publication_status === 'UNSUPPORTED');
    expect(unsupportedTool).toBeDefined();
    expect(isToolPublished(unsupportedTool!)).toBe(false);
    expect(locs.some((u) => u.includes(`/${unsupportedTool!.slug}/`))).toBe(false);

    // Check verified tool IS in sitemap.xml with /converters/ prefix
    expect(locs.some((u) => u.endsWith('/converters/txt-to-pdf/'))).toBe(true);
  });

  it('maintains live category counts summing to 2,000 total tools', () => {
    const cats = getCategoriesWithLiveCounts();
    const total = cats.reduce((acc, c) => acc + c.total_tools, 0);
    expect(total).toBe(2000);
  });
});

describe('Monetag Non-Blocking Configuration', () => {
  it('preserves exact Monetag direct links and session caps', () => {
    expect(MONETAG_CONFIG.firstClickDirectLink).toBe('https://uplcm.com/4/12282219');
    expect(MONETAG_CONFIG.downloadDirectLink).toBe('https://uplcm.com/4/10649566');
    expect(MONETAG_CONFIG.maxOpensPerSession).toBeGreaterThanOrEqual(1);
    expect(typeof canTriggerSponsoredAction()).toBe('boolean');
  });
});
