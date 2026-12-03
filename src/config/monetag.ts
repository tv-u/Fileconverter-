export interface MonetagConfig {
  enabled: boolean;
  firstClickDirectLink: string;
  downloadDirectLink: string;
  maxOpensPerSession: number;
  cooldownMs: number;
}

export const MONETAG_CONFIG: MonetagConfig = {
  enabled: true,
  firstClickDirectLink: 'https://uplcm.com/4/12282219',
  downloadDirectLink: 'https://uplcm.com/4/10649566',
  maxOpensPerSession: 2,
  cooldownMs: 120_000,
};

const SESSION_COUNT_KEY = 'goo_monetag_open_count';
const SESSION_LAST_OPEN_KEY = 'goo_monetag_last_open_at';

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
 * Checks session eligibility and records an optional user-initiated sponsored action.
 * Never blocks, delays, replaces, or interferes with Upload, Convert, Navigation, or File Download.
 */
export function openSponsoredPartnerAction(
  slot: 'firstClickDirectLink' | 'downloadDirectLink'
): { opened: boolean; blocked: boolean; url: string } {
  const url = MONETAG_CONFIG[slot];
  if (!MONETAG_CONFIG.enabled || typeof window === 'undefined') {
    return { opened: false, blocked: false, url };
  }
  if (!canTriggerSponsoredAction()) {
    return { opened: false, blocked: true, url };
  }
  recordSponsoredOpen();
  return { opened: true, blocked: false, url };
}
