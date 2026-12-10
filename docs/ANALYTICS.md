# Analytics metrics

This is the list of every custom analytics event the site sends, what each field means, and how it's worked out.
**When you add or change a metric, update this file in the same pull request.**

- **Where the data goes:** Google Analytics 4, property `G-L84HD9Z1XJ`, through the Google tag in `index.html`. There's no separate server or database.
- **Code:** `src/utility/analytics.js`. It's started in `src/main.jsx` and called from `src/components/Calculator.jsx`.
- **Tests:** `tests/analytics.test.js`
- **Privacy rule:** a visitor's weight, FTP and exact W/kg are never sent. See [Privacy](#privacy).

## Contents

- [All metrics at a glance](#all-metrics-at-a-glance)
- [Events](#events)
  - [visit_context](#visit_context)
  - [calculate_wpk](#calculate_wpk)
  - [unit_change](#unit_change)
  - [engagement_time](#engagement_time)
- [Privacy](#privacy)
- [Viewing the data in GA4](#viewing-the-data-in-ga4)
- [Known limitations](#known-limitations)
- [Adding a new metric](#adding-a-new-metric)

## All metrics at a glance

| Event | Field | What it tells you | Example |
| --- | --- | --- | --- |
| `visit_context` | `referrer_domain` | Which site sent the visitor | `www.instagram.com` |
| `visit_context` | `utm_source` | Campaign source tag on the link they clicked | `instagram` |
| `visit_context` | `utm_medium` | Campaign medium tag | `social` |
| `visit_context` | `utm_campaign` | Campaign name tag | `spring` |
| `visit_context` | `device_type` | Phone, tablet or desktop | `mobile` |
| `visit_context` | `language` | Browser language | `en-US` |
| `visit_context` | `timezone` | Device time zone | `America/Los_Angeles` |
| `visit_context` | `visitor_type` | First visit from this browser, or a repeat | `returning` |
| `calculate_wpk` | `wpk_band` | Range their W/kg result falls in | `3.0-3.5` |
| `calculate_wpk` | `unit` | Units they used for the calculation | `imperial` |
| `unit_change` | `unit` | Units they switched to | `metric` |
| `engagement_time` | `seconds` | Time on the page before leaving or switching tabs | `42` |

## Events

### visit_context

**When it's sent:** once each time the page loads (unless the visitor has [opted out](#privacy)).

**What it tells you:** where visitors come from, which campaigns work, what devices they use, and how many come back.

**Example payload**

A first-time visitor on a phone who tapped a link in an Instagram post:

```json
{
  "referrer_domain": "www.instagram.com",
  "utm_source": "instagram",
  "utm_medium": "social",
  "utm_campaign": "spring",
  "device_type": "mobile",
  "language": "en-US",
  "timezone": "America/Los_Angeles",
  "visitor_type": "new"
}
```

**How each field is derived** (all worked out in the visitor's browser by `getVisitContext()`):

| Field | How it's derived | Possible values |
| --- | --- | --- |
| `referrer_domain` | Takes `document.referrer` (the page that linked here) and keeps only its hostname. If it's empty, the visitor typed the address or used a bookmark. If it's this site's own hostname, it's an internal link. If it can't be read as a URL, it's unknown. See `getReferrerDomain()`. | Any hostname, `(direct)`, `(internal)`, `(unknown)` |
| `utm_source` | The `utm_source` value in the page URL. | Any text, or `(none)` |
| `utm_medium` | The `utm_medium` value in the page URL. | Any text, or `(none)` |
| `utm_campaign` | The `utm_campaign` value in the page URL. | Any text, or `(none)` |
| `device_type` | Browser window width (`window.innerWidth`). See `getDeviceType()`. | `mobile` (under 768 px), `tablet` (768–1023 px), `desktop` (1024 px and up), `unknown` |
| `language` | The browser's preferred language (`navigator.language`). | `en-US`, `fr-FR`, … or `unknown` |
| `timezone` | The device's time zone from `Intl.DateTimeFormat().resolvedOptions().timeZone`. | `Europe/London`, … or `unknown` |
| `visitor_type` | Looks in the browser's local storage for the key `wpkg_returning`. If it's `1`, the visitor is returning; otherwise they're new. The key is then set to `1` for next time. If the browser blocks storage, the visitor counts as new. See `getVisitorType()`. | `new`, `returning` |

**Tagging links for campaigns:** add UTM tags to any link you share so you can tell posts apart in reports, for example:

```
https://wattsperkiloforthegirls.com/?utm_source=instagram&utm_medium=social&utm_campaign=spring
```

### calculate_wpk

**When it's sent:** once a W/kg result has stayed the same for 1.5 seconds, and only if it's in a different band from the last result sent during this page view.

**What it tells you:** how many people actually use the calculator, the spread of rider ability, and whether people use pounds or kilograms.

**Example payload**

A rider enters 190 W and 128 lbs (58.1 kg), so their W/kg is 3.27:

```json
{
  "wpk_band": "3.0-3.5",
  "unit": "imperial"
}
```

**How it's derived**

The calculator updates the result on every keystroke, so the event waits for the visitor to stop typing (the `useEffect` in `Calculator.jsx`):

1. Each time the W/kg result or the unit changes, a 1.5-second timer restarts (`TRACK_DELAY_MS`).
2. If the result is empty (a box is blank, or not a positive number), nothing is sent.
3. When the timer runs out, the result is turned into a band.
4. The event is sent only if that band is different from the last one sent. Changing 190 W to 195 W at 63 kg (3.02 → 3.10 W/kg) stays in `3.0-3.5`, so it sends one event, not two.

| Field | How it's derived | Possible values |
| --- | --- | --- |
| `wpk_band` | The W/kg result rounded down to the nearest 0.5, written as a range up to 0.5 above it. Everything 7.0 and over is grouped as `7.0+`. See `getWPKBand()`. | `0.0-0.5`, `0.5-1.0`, … `6.5-7.0`, `7.0+`, `invalid` |
| `unit` | The unit setting when the result settled. | `imperial`, `metric` |

**Band formula:** `low = floor(W/kg × 2) ÷ 2`, and the band is `low` up to `low + 0.5`.

| W/kg result | × 2 | Rounded down | ÷ 2 | Band |
| --- | --- | --- | --- | --- |
| 0.4 | 0.8 | 0 | 0.0 | `0.0-0.5` |
| 3.27 | 6.54 | 6 | 3.0 | `3.0-3.5` |
| 4.5 | 9.0 | 9 | 4.5 | `4.5-5.0` |
| 7.8 | — | — | — | `7.0+` |

### unit_change

**When it's sent:** each time the visitor switches between Imperial and Metric. Clicking the unit that's already selected sends nothing.

**What it tells you:** whether the default unit (Imperial) suits most visitors.

**Example payload**

```json
{
  "unit": "metric"
}
```

| Field | How it's derived | Possible values |
| --- | --- | --- |
| `unit` | The unit they switched to, from `handleUnitChange()` in `Calculator.jsx`. | `imperial`, `metric` |

### engagement_time

**When it's sent:** each time the page becomes hidden, meaning the visitor switches tabs or apps, minimizes the window, or closes the tab.

**What it tells you:** how long people stay on the page.

**Example payload**

```json
{
  "seconds": 42
}
```

| Field | How it's derived | Possible values |
| --- | --- | --- |
| `seconds` | Time from page load until the page was hidden, rounded to the nearest whole second. Listens for the browser's `visibilitychange` event. | `0` and up |

The timer keeps counting if the visitor comes back. Someone who switches away at 20 seconds and again at 60 seconds sends `20`, then `60`. **Use the largest value per visit as their total time on the page.**

## Privacy

| | |
| --- | --- |
| **Never sent** | Weight, FTP, the exact W/kg result, the full link the visitor came from (only its domain), names, email addresses, account IDs |
| **Opt-out** | If the browser has Do Not Track on (`navigator.doNotTrack` or `window.doNotTrack` is `"1"`) or Global Privacy Control on (`navigator.globalPrivacyControl` is `true`), none of these events are sent and nothing is saved in the browser. See `hasOptedOut()`. |
| **Saved in the browser** | One local storage item, `wpkg_returning = "1"`, used only for `visitor_type`. It holds no ID. |
| **Collected by Google Analytics itself** | Page views, approximate location (from IP address), browser, operating system, device, and GA's own cookie ID. The opt-out above only covers the custom events in this file, not GA's automatic data. |

## Viewing the data in GA4

Event counts show in GA4 straight away. **The fields only show in reports once they're registered as custom dimensions:** in GA4, go to Admin → Custom definitions → Create custom dimension, set the scope to **Event**, and add each one below.

| Parameter | Register as | Sent with |
| --- | --- | --- |
| `wpk_band` | Custom dimension | `calculate_wpk` |
| `unit` | Custom dimension | `calculate_wpk`, `unit_change` |
| `visitor_type` | Custom dimension | `visit_context` |
| `referrer_domain` | Custom dimension | `visit_context` |
| `utm_campaign` | Custom dimension | `visit_context` |
| `device_type` | Custom dimension | `visit_context` |
| `seconds` | Custom metric (unit: seconds) | `engagement_time` |

GA4 already reports UTM source, UTM medium, language and device category under its own names, so registering those is optional.

**Where to look:**

- **Reports → Realtime:** events as they come in. The quickest check after a deploy.
- **Admin → DebugView:** every event and field from your own browser, with the Google Analytics Debugger Chrome extension switched on.
- **Reports → Engagement → Events:** totals for each event over time.
- **Explore:** custom reports, for example `wpk_band` split by `device_type`.

## Known limitations

- **`visitor_type` is per browser, not per person.** The same rider on a phone and a laptop counts as new twice. Clearing site data or using a private window resets it, and Safari deletes the flag after about 7 days without a visit. Any earlier page load counts, including a refresh.
- **`visitor_type` won't match GA4's own new/returning figures**, because GA4 uses its cookie instead of this flag.
- **`device_type` is a guess based on window width.** A narrow desktop window counts as mobile.
- **`calculate_wpk` isn't a count of people.** One visitor can send several events if their result moves between bands, and someone who leaves within 1.5 seconds of typing sends none.
- **`engagement_time` can be missed.** Some mobile browsers close a tab without telling the page.
- **Opted-out visitors don't appear in these events**, but still appear in GA4's automatic page views.

## Adding a new metric

1. Add a function to `src/utility/analytics.js` that calls `track('event_name', { ...fields })`. Use `snake_case` names. GA4 limits event names to 40 characters.
2. Don't send anything that identifies a person or reveals their body measurements. Round or group numbers into bands as `getWPKBand()` does.
3. Add a test to `tests/analytics.test.js`.
4. Add the event to [All metrics at a glance](#all-metrics-at-a-glance) and give it its own section under [Events](#events). Include when it's sent, what it tells you, an example payload and how each field is derived.
5. After deploying, register any new fields in GA4 (see [Viewing the data in GA4](#viewing-the-data-in-ga4)).
