import aliasesData from '../registry/aliases.json';
import categoriesData from '../registry/categories.json';
import toolsData from '../registry/tools.json';
import type { AliasesRegistry, CategoryId, CategoryRecord, ToolRecord, ToolStatus } from '../registry/schema';

const ADMIN_OVERRIDES_KEY = 'goo_convert_admin_tool_overrides';
const CUSTOM_TOOLS_KEY = 'goo_convert_admin_custom_tools';
const MAINTENANCE_MODE_KEY = 'goo_convert_maintenance_mode';

const baseTools = toolsData as ToolRecord[];
const baseCategories = categoriesData as CategoryRecord[];
const aliases = aliasesData as AliasesRegistry;

export const CATEGORY_IDS = new Set<string>(baseCategories.map((c) => c.id));

export function getToolPermalink(toolOrSlug: ToolRecord | string): string {
  const slug = typeof toolOrSlug === 'string' ? toolOrSlug : toolOrSlug.slug;
  return `/converters/${slug.replace(/^\/+|\/+$/g, '')}/`;
}

export function getCategoryPermalink(categoryId: string): string {
  return `/converters/${categoryId.replace(/^\/+|\/+$/g, '')}/`;
}

export function getGlobalMaintenanceMode(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(MAINTENANCE_MODE_KEY) === 'true';
}

export function setGlobalMaintenanceMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(MAINTENANCE_MODE_KEY, enabled ? 'true' : 'false');
}

function getToolOverrides(): Record<string, Partial<ToolRecord>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ADMIN_OVERRIDES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Partial<ToolRecord>>) : {};
  } catch {
    return {};
  }
}

function getCustomTools(): ToolRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_TOOLS_KEY);
    return raw ? (JSON.parse(raw) as ToolRecord[]) : [];
  } catch {
    return [];
  }
}

export function getAllTools(): ToolRecord[] {
  const overrides = getToolOverrides();
  const custom = getCustomTools();
  const merged = baseTools.map((t) => (overrides[t.tool_id] ? { ...t, ...overrides[t.tool_id] } : t));
  return [...merged, ...custom];
}

export function isToolPublished(tool: ToolRecord): boolean {
  return (
    tool.status === 'active' &&
    tool.engine !== 'native-pending' &&
    (!tool.publication_status || tool.publication_status === 'VERIFIED_WORKING')
  );
}

export function getPublishedTools(): ToolRecord[] {
  return getAllTools().filter(isToolPublished);
}

export function getPublicationAuditSummary() {
  const all = getAllTools();
  const verified = all.filter((t) => isToolPublished(t));
  const unsupported = all.filter((t) => t.publication_status === 'UNSUPPORTED' || t.engine === 'native-pending');
  const tooHeavy = all.filter((t) => t.publication_status === 'TOO_HEAVY');
  const failedTest = all.filter((t) => t.publication_status === 'FAILED_TEST');
  const textCapable = verified.filter((t) => t.supportsTextInput);

  return {
    totalRegistered: all.length,
    publishedVerified: verified.length,
    excludedUnsupported: unsupported.length,
    excludedTooHeavy: tooHeavy.length,
    excludedFailedTest: failedTest.length,
    textCapablePublished: textCapable.length,
  };
}

export function updateToolOverride(toolId: string, patch: Partial<ToolRecord>): void {
  if (typeof window === 'undefined') return;
  const current = getToolOverrides();
  current[toolId] = { ...(current[toolId] || {}), ...patch };
  window.localStorage.setItem(ADMIN_OVERRIDES_KEY, JSON.stringify(current));
}

export function addCustomTool(tool: ToolRecord): void {
  if (typeof window === 'undefined') return;
  const current = getCustomTools();
  current.push(tool);
  window.localStorage.setItem(CUSTOM_TOOLS_KEY, JSON.stringify(current));
}

export function getCategoriesWithLiveCounts(): CategoryRecord[] {
  const all = getAllTools();
  return baseCategories.map((cat) => {
    const list = all.filter((t) => t.category === cat.id);
    return {
      ...cat,
      total_tools: list.length,
      active_tools: list.filter((t) => isToolPublished(t)).length,
    };
  });
}

export function resolveToolBySlug(rawSlug: string): ToolRecord | null {
  const clean = rawSlug.toLowerCase().replace(/^\/+|\/+$/g, '');
  const redirected = aliases.slug_redirects[clean] || clean;
  const all = getAllTools();
  return (
    all.find((t) => t.slug === redirected || t.aliases.includes(clean)) || null
  );
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) dp[j] = prev;
      else dp[j] = Math.min(prev + 1, dp[j] + 1, dp[j - 1] + 1);
      prev = temp;
    }
  }
  return dp[b.length];
}

function normalizeQueryTokens(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/\b(convert|converter|into|from|file|files|tool)\b/g, ' ')
    .replace(/[^a-z0-9.-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => aliases.format_aliases[tok] || tok);
}

export interface ToolSearchOptions {
  category?: CategoryId | 'all';
  activeOnly?: boolean;
  fromFormat?: string;
  toFormat?: string;
  statusFilter?: ToolStatus | 'all';
  limit?: number;
}

export function searchTools(query: string, options: ToolSearchOptions = {}): ToolRecord[] {
  const all = getAllTools();
  let list = all;

  if (options.category && options.category !== 'all') {
    list = list.filter((t) => t.category === options.category);
  }
  if (options.activeOnly) {
    list = list.filter((t) => isToolPublished(t));
  }
  if (options.statusFilter && options.statusFilter !== 'all') {
    list = list.filter((t) => t.status === options.statusFilter);
  }
  if (options.fromFormat && options.fromFormat !== 'all') {
    list = list.filter((t) => t.input_formats.includes(options.fromFormat!));
  }
  if (options.toFormat && options.toFormat !== 'all') {
    list = list.filter((t) => t.output_formats.includes(options.toFormat!));
  }

  const trimmed = query.trim();
  if (!trimmed) {
    return options.limit ? list.slice(0, options.limit) : list;
  }

  const tokens = normalizeQueryTokens(trimmed);
  const rawLower = trimmed.toLowerCase();
  const isPairQuery = /\bto\b/.test(rawLower);
  const nonToTokens = tokens.filter((t) => t !== 'to');

  const scored: { tool: ToolRecord; score: number }[] = [];

  for (const tool of list) {
    const src = tool.input_formats[0];
    const dst = tool.output_formats[0];
    const nameLower = tool.name.toLowerCase();
    let score = 0;

    if (tool.tool_id.toLowerCase() === rawLower || tool.slug === rawLower) {
      score += 200;
    } else if (nameLower.includes(rawLower)) {
      score += 100;
    } else if (tool.long_tail_keywords?.some((kw) => kw.toLowerCase().includes(rawLower))) {
      score += 80;
    }

    if (isPairQuery && nonToTokens.length >= 2) {
      const qFrom = nonToTokens[0];
      const qTo = nonToTokens[1];
      if (src === qFrom && dst === qTo) score += 180;
      else if (src.startsWith(qFrom) && dst.startsWith(qTo)) score += 90;
      else if (levenshtein(src, qFrom) <= 1 && levenshtein(dst, qTo) <= 1) score += 60;
    } else {
      for (const tok of nonToTokens) {
        if (src === tok || dst === tok) score += 50;
        else if (tool.slug.includes(tok) || nameLower.includes(tok)) score += 25;
        else if (tool.aliases.some((a) => a.includes(tok))) score += 20;
        else if (tool.long_tail_keywords?.some((kw) => kw.toLowerCase().includes(tok))) score += 16;
        else if (tok.length >= 3 && (levenshtein(src, tok) <= 1 || levenshtein(dst, tok) <= 1)) score += 15;
      }
    }

    if (score > 0) {
      if (isToolPublished(tool)) score += 10;
      if (tool.popular) score += 5;
      scored.push({ tool, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.tool.number - b.tool.number);
  const results = scored.map((s) => s.tool);
  return options.limit ? results.slice(0, options.limit) : results;
}

export function getRelatedTools(tool: ToolRecord, limit = 8): ToolRecord[] {
  const all = getAllTools();
  const active = all.filter((t) => t.tool_id !== tool.tool_id && isToolPublished(t));
  const samePairReverse = active.filter(
    (t) => t.input_formats[0] === tool.output_formats[0] && t.output_formats[0] === tool.input_formats[0]
  );
  const sameInput = active.filter(
    (t) => t.input_formats[0] === tool.input_formats[0] && t.output_formats[0] !== tool.input_formats[0]
  );
  const sameOutput = active.filter(
    (t) => t.output_formats[0] === tool.output_formats[0] && t.input_formats[0] !== tool.input_formats[0]
  );

  const combined: ToolRecord[] = [];
  const seen = new Set<string>();
  for (const candidate of [...samePairReverse, ...sameInput, ...sameOutput]) {
    if (!seen.has(candidate.tool_id)) {
      seen.add(candidate.tool_id);
      combined.push(candidate);
      if (combined.length >= limit) break;
    }
  }
  return combined;
}

export function suggestToolsForFormat(detectedExt: string, limit = 12): ToolRecord[] {
  const normalized = aliases.format_aliases[detectedExt.toLowerCase()] || detectedExt.toLowerCase();
  const all = getAllTools();
  return all
    .filter((t) => isToolPublished(t) && t.input_formats.includes(normalized))
    .slice(0, limit);
}

export function getUniqueFormats(): string[] {
  const set = new Set<string>();
  for (const t of baseTools) {
    t.input_formats.forEach((f) => set.add(f));
    t.output_formats.forEach((f) => set.add(f));
  }
  return Array.from(set).sort();
}
