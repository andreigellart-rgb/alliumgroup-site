/* Google Analytics 4 with Consent Mode v2.
   Loaded synchronously as the first script in <head> of every page.
   Set GA_ID to '' to switch the tag off completely (nothing is loaded or pushed). */
(function () {
  var GA_ID = 'G-41DWFZ645D';
  var ADS_ID = 'AW-18663659081'; // Google Ads remarketing: configured only after the visitor allows Advertising. '' switches it off.
  var VERSION = 2; // raise when the consent wording changes: older choices are ignored and the banner is shown again
  var KEY = 'allium_consent', MAX_AGE = 1000 * 60 * 60 * 24 * 183; // choice is kept for 6 months

  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!c || c.v !== VERSION || typeof c.ts !== 'number' || Date.now() - c.ts > MAX_AGE) return null;
      return { analytics: !!c.analytics, ads: !!c.ads, ts: c.ts };
    } catch (e) { return null; }
  }
  function toState(c) {
    var a = c.analytics ? 'granted' : 'denied', d = c.ads ? 'granted' : 'denied';
    return { analytics_storage: a, ad_storage: d, ad_user_data: d, ad_personalization: d };
  }
  function update(c) { if (GA_ID) gtag('consent', 'update', toState(c)); }
  function save(c) {
    var v = { analytics: !!c.analytics, ads: !!c.ads, ts: Date.now(), v: VERSION };
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    update(v);
    if (GA_ID) startAds(v);
    return v;
  }

  window.ALLIUM_CONSENT = { id: GA_ID, key: KEY, maxAge: MAX_AGE, read: read, save: save };
  if (!GA_ID) return;

  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  window.gtag = gtag;

  // 1. Default: everything denied until the visitor chooses.
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', wait_for_update: 500 });
  gtag('set', 'ads_data_redaction', true);
  gtag('set', 'url_passthrough', true);

  // Google Ads tag: configured once, only after Advertising is allowed.
  var adsOn = false;
  function startAds(c) { if (ADS_ID && c.ads && !adsOn) { adsOn = true; gtag('config', ADS_ID); } }

  // 2. A choice saved earlier (not older than 6 months) is applied before the tag loads.
  var stored = read();
  if (stored) update(stored);

  // 3. The tag itself.
  var s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);
  gtag('js', new Date());
  // ?debug_mode=1 in the page URL: this visit shows up in GA4 DebugView (config flag + debug_mode on every event, see site.js).
  var debug = /[?&]debug_mode=1(&|$)/.test(location.search);
  window.ALLIUM_CONSENT.debug = debug;
  gtag('config', GA_ID, debug ? { debug_mode: true } : {});
  if (stored) startAds(stored);
})();
