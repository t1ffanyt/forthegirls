// Small analytics layer on top of the Google tag (gtag.js) loaded in index.html.
// It adds visit context and calculator events that GA4 doesn't collect on its own.
// Raw weight and FTP are never sent: only the unit picked and a rounded W/kg band.

let send = null;
let enabled = false;

export function initAnalytics(options = {}) {
  const win = options.window || (typeof window !== 'undefined' ? window : null);

  send =
    options.send ||
    ((eventName, params) => {
      if (win && typeof win.gtag === 'function') {
        win.gtag('event', eventName, params);
      }
    });
  enabled = !!win && !hasOptedOut(win);

  if (!enabled) return false;

  track('visit_context', getVisitContext(win));

  const startTime = Date.now();
  win.document?.addEventListener?.('visibilitychange', () => {
    if (win.document.visibilityState === 'hidden') {
      track('engagement_time', { seconds: Math.round((Date.now() - startTime) / 1000) });
    }
  });

  return true;
}

export function track(eventName, params = {}) {
  if (enabled && send) send(eventName, params);
}

export function trackCalculation(wpk, unit) {
  track('calculate_wpk', { wpk_band: getWPKBand(wpk), unit });
}

export function trackUnitChange(unit) {
  track('unit_change', { unit });
}

// Honors the browser's Do Not Track and Global Privacy Control signals.
export function hasOptedOut(win) {
  const nav = win.navigator || {};
  return nav.doNotTrack === '1' || win.doNotTrack === '1' || nav.globalPrivacyControl === true;
}

function getVisitContext(win) {
  const params = new URLSearchParams(win.location?.search || '');
  return {
    referrer_domain: getReferrerDomain(win.document?.referrer, win.location?.hostname),
    utm_source: params.get('utm_source') || '(none)',
    utm_medium: params.get('utm_medium') || '(none)',
    utm_campaign: params.get('utm_campaign') || '(none)',
    device_type: getDeviceType(win.innerWidth),
    language: win.navigator?.language || 'unknown',
    timezone: getTimezone(),
    visitor_type: getVisitorType(win),
  };
}

export function getReferrerDomain(referrer, ownHost) {
  if (!referrer) return '(direct)';
  try {
    const host = new URL(referrer).hostname;
    return host === ownHost ? '(internal)' : host;
  } catch {
    return '(unknown)';
  }
}

export function getDeviceType(width) {
  if (!width) return 'unknown';
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

function getTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
  } catch {
    return 'unknown';
  }
}

// Uses a localStorage flag; falls back to 'new' when storage is blocked.
function getVisitorType(win) {
  try {
    const key = 'wpkg_returning';
    const returning = win.localStorage.getItem(key) === '1';
    win.localStorage.setItem(key, '1');
    return returning ? 'returning' : 'new';
  } catch {
    return 'new';
  }
}

/**
 * Groups a result into a 0.5 W/kg band, e.g. 3.27 -> "3.0-3.5".
 */
export function getWPKBand(wpk) {
  const value = Number(wpk);
  if (!Number.isFinite(value) || value <= 0) return 'invalid';
  if (value >= 7) return '7.0+';
  const low = Math.floor(value * 2) / 2;
  return `${low.toFixed(1)}-${(low + 0.5).toFixed(1)}`;
}
