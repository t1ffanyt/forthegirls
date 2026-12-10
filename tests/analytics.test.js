import {
  getDeviceType,
  getReferrerDomain,
  getWPKBand,
  initAnalytics,
  trackCalculation,
  trackUnitChange,
} from '../src/utility/analytics.js';

function fakeWindow(overrides = {}) {
  const store = {};
  return {
    navigator: { language: 'en-US' },
    location: { search: '?utm_source=instagram&utm_campaign=spring', hostname: 'wattsperkiloforthegirls.com' },
    document: { referrer: 'https://www.instagram.com/some/post', addEventListener: () => {} },
    innerWidth: 400,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => {
        store[k] = v;
      },
    },
    ...overrides,
  };
}

function recorder() {
  const events = [];
  return { events, send: (name, params) => events.push({ name, params }) };
}

describe('initAnalytics', () => {
  test('sends visit context', () => {
    const { events, send } = recorder();
    initAnalytics({ window: fakeWindow(), send });

    expect(events[0].name).toBe('visit_context');
    expect(events[0].params).toMatchObject({
      referrer_domain: 'www.instagram.com',
      utm_source: 'instagram',
      utm_medium: '(none)',
      utm_campaign: 'spring',
      device_type: 'mobile',
      language: 'en-US',
      visitor_type: 'new',
    });
  });

  test('marks a second visit as returning', () => {
    const win = fakeWindow();
    const { events, send } = recorder();
    initAnalytics({ window: win, send });
    initAnalytics({ window: win, send });

    expect(events[1].params.visitor_type).toBe('returning');
  });

  test('sends nothing when Do Not Track or Global Privacy Control is on', () => {
    const { events, send } = recorder();

    expect(initAnalytics({ window: fakeWindow({ navigator: { doNotTrack: '1' } }), send })).toBe(false);
    trackCalculation(3.2, 'metric');
    expect(initAnalytics({ window: fakeWindow({ navigator: { globalPrivacyControl: true } }), send })).toBe(false);

    expect(events).toEqual([]);
  });
});

describe('calculator events', () => {
  test('tracks calculations as a W/kg band, never the raw numbers', () => {
    const { events, send } = recorder();
    initAnalytics({ window: fakeWindow(), send });
    trackCalculation(3.27, 'imperial');
    trackUnitChange('metric');

    expect(events.slice(1)).toEqual([
      { name: 'calculate_wpk', params: { wpk_band: '3.0-3.5', unit: 'imperial' } },
      { name: 'unit_change', params: { unit: 'metric' } },
    ]);
  });
});

describe('helpers', () => {
  test('getWPKBand', () => {
    expect(getWPKBand(0.4)).toBe('0.0-0.5');
    expect(getWPKBand(4.5)).toBe('4.5-5.0');
    expect(getWPKBand(7.8)).toBe('7.0+');
    expect(getWPKBand('abc')).toBe('invalid');
    expect(getWPKBand(null)).toBe('invalid');
  });

  test('getReferrerDomain', () => {
    expect(getReferrerDomain('', 'a.com')).toBe('(direct)');
    expect(getReferrerDomain('https://a.com/x', 'a.com')).toBe('(internal)');
    expect(getReferrerDomain('https://strava.com/club', 'a.com')).toBe('strava.com');
    expect(getReferrerDomain('not a url', 'a.com')).toBe('(unknown)');
  });

  test('getDeviceType', () => {
    expect(getDeviceType(375)).toBe('mobile');
    expect(getDeviceType(800)).toBe('tablet');
    expect(getDeviceType(1440)).toBe('desktop');
  });
});
