export interface MonetagConfig {
  enabled: boolean;
  firstClickDirectLink: string;
  downloadDirectLink: string;
  conversionCompleteDirectLink: string;
  stickyBannerDirectLink: string;
  maxOpensPerSession: number;
  cooldownMs: number;
}

export type MonetagSlot =
  | 'firstClickDirectLink'
  | 'downloadDirectLink'
  | 'conversionCompleteDirectLink'
  | 'stickyBannerDirectLink';

export const MONETAG_DIRECT_LINKS: string[] = [
  'https://uplcm.com/4/12282219',
  'https://uplcm.com/4/10649566',
  'https://uplcm.com/4/10649860',
  'https://uplcm.com/4/10645051',
];

export const MONETAG_CONFIG: MonetagConfig = {
  enabled: true,
  firstClickDirectLink: 'https://uplcm.com/4/12282219',
  downloadDirectLink: 'https://uplcm.com/4/10649566',
  conversionCompleteDirectLink: 'https://uplcm.com/4/10649860',
  stickyBannerDirectLink: 'https://uplcm.com/4/10645051',
  maxOpensPerSession: 6,
  cooldownMs: 30_000,
};

const SESSION_COUNT_KEY = 'goo_monetag_open_count';
const SESSION_LAST_OPEN_KEY = 'goo_monetag_last_open_at';
const SESSION_ROTATION_KEY = 'goo_monetag_rotation_idx';

export function getMonetagSlotUrl(slot: MonetagSlot): string {
  return MONETAG_CONFIG[slot] || MONETAG_DIRECT_LINKS[0];
}

export function getNextRotatingMonetagUrl(): string {
  if (typeof window === 'undefined') return MONETAG_DIRECT_LINKS[0];
  try {
    const idx = parseInt(window.sessionStorage.getItem(SESSION_ROTATION_KEY) || '0', 10);
    const url = MONETAG_DIRECT_LINKS[idx % MONETAG_DIRECT_LINKS.length];
    window.sessionStorage.setItem(SESSION_ROTATION_KEY, String((idx + 1) % MONETAG_DIRECT_LINKS.length));
    return url;
  } catch {
    return MONETAG_DIRECT_LINKS[0];
  }
}

export function canTriggerSponsoredAction(): boolean {
  if (!MONETAG_CONFIG.enabled || typeof window === 'undefined') return false;
  try {
    const count = parseInt(window.sessionStorage.getItem(SESSION_COUNT_KEY) || '0', 10);
    const last = parseInt(window.sessionStorage.getItem(SESSION_LAST_OPEN_KEY) || '0', 10);
    if (count >= MONETAG_CONFIG.maxOpensPerSession) return false;
    if (last > 0 && Date.now() - last < MONETAG_CONFIG.cooldownMs) return false;
    return true;
  } catch {
    return false;
  }
}

export function recordSponsoredOpen(): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = parseInt(window.sessionStorage.getItem(SESSION_COUNT_KEY) || '0', 10);
    window.sessionStorage.setItem(SESSION_COUNT_KEY, String(prev + 1));
    window.sessionStorage.setItem(SESSION_LAST_OPEN_KEY, String(Date.now()));
  } catch {
    // ignore storage errors in restricted iframes
  }
}

/**
 * Records an optional user-initiated sponsored action without ever blocking
 * Upload, Convert, Navigation, or real File Download.
 */
export function openSponsoredPartnerAction(
  slot: MonetagSlot
): { opened: boolean; blocked: boolean; url: string } {
  const url = getMonetagSlotUrl(slot);
  if (!MONETAG_CONFIG.enabled || typeof window === 'undefined') {
    return { opened: false, blocked: false, url };
  }
  if (!canTriggerSponsoredAction()) {
    return { opened: false, blocked: true, url };
  }
  recordSponsoredOpen();
  return { opened: true, blocked: false, url };
}
