export interface ConversionHistoryEntry {
  id: string;
  toolId: string;
  toolName: string;
  toolSlug: string;
  inputFilename: string;
  outputFilename: string;
  originalSize: number;
  outputSize: number;
  elapsedMs: number;
  timestamp: string;
}

export interface PlatformErrorLog {
  id: string;
  toolId?: string;
  context: string;
  message: string;
  timestamp: string;
}

export interface FeedbackReport {
  id: string;
  toolSlug?: string;
  type: 'feedback' | 'abuse' | 'bug';
  message: string;
  timestamp: string;
}

const FAVORITES_KEY = 'goo_convert_favorites';
const RECENT_KEY = 'goo_convert_recent';
const USAGE_KEY = 'goo_convert_usage_counts';
const HISTORY_KEY = 'goo_convert_history';
const ERRORS_KEY = 'goo_convert_error_logs';
const FEEDBACK_KEY = 'goo_convert_feedback';

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, val: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

export function getFavorites(): string[] {
  return readJson<string[]>(FAVORITES_KEY, []);
}

export function toggleFavorite(toolId: string): string[] {
  const current = getFavorites();
  const next = current.includes(toolId)
    ? current.filter((id) => id !== toolId)
    : [toolId, ...current].slice(0, 60);
  writeJson(FAVORITES_KEY, next);
  return next;
}

export function getRecentToolIds(): string[] {
  return readJson<string[]>(RECENT_KEY, []);
}

export function recordToolVisit(toolId: string): void {
  const current = getRecentToolIds().filter((id) => id !== toolId);
  writeJson(RECENT_KEY, [toolId, ...current].slice(0, 20));
}

export function getUsageCounts(): Record<string, number> {
  return readJson<Record<string, number>>(USAGE_KEY, {});
}

export function incrementToolUsage(toolId: string): void {
  const counts = getUsageCounts();
  counts[toolId] = (counts[toolId] || 0) + 1;
  writeJson(USAGE_KEY, counts);
}

export function getConversionHistory(): ConversionHistoryEntry[] {
  return readJson<ConversionHistoryEntry[]>(HISTORY_KEY, []);
}

export function addConversionHistory(entry: Omit<ConversionHistoryEntry, 'id' | 'timestamp'>): void {
  const list = getConversionHistory();
  const full: ConversionHistoryEntry = {
    ...entry,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  };
  writeJson(HISTORY_KEY, [full, ...list].slice(0, 50));
}

export function clearConversionHistory(): void {
  writeJson(HISTORY_KEY, []);
}

export function getErrorLogs(): PlatformErrorLog[] {
  return readJson<PlatformErrorLog[]>(ERRORS_KEY, []);
}

export function logPlatformError(context: string, message: string, toolId?: string): void {
  const list = getErrorLogs();
  const entry: PlatformErrorLog = {
    id: crypto.randomUUID(),
    toolId,
    context,
    message,
    timestamp: new Date().toISOString(),
  };
  writeJson(ERRORS_KEY, [entry, ...list].slice(0, 100));
}

export function clearErrorLogs(): void {
  writeJson(ERRORS_KEY, []);
}

export function getFeedbackReports(): FeedbackReport[] {
  return readJson<FeedbackReport[]>(FEEDBACK_KEY, []);
}

export function submitFeedbackReport(type: FeedbackReport['type'], message: string, toolSlug?: string): void {
  const list = getFeedbackReports();
  const entry: FeedbackReport = {
    id: crypto.randomUUID(),
    type,
    message,
    toolSlug,
    timestamp: new Date().toISOString(),
  };
  writeJson(FEEDBACK_KEY, [entry, ...list].slice(0, 100));
}
