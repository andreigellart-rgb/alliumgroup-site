// Checks for the GA4 / Consent Mode v2 integration of alliumgroup.eu.
// Usage: cd tests && npm install && npm test        (needs Google Chrome; set CHROME=/path/to/chrome to override)
// Options: BASE=https://alliumgroup.eu/ npm test   to check the live site instead of a local server.
// Nothing reaches Google Analytics or the lead endpoint: those requests are intercepted and aborted.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 8771;
const GA_ID = (readFileSync(join(ROOT, 'assets/consent.js'), 'utf8').match(/GA_ID = '([^']*)'/) || [])[1];
const PII = ['test@example.com', 'Test Person', 'Test%20Person', 'Test Co', 'Test%20Co', '+372000', '372000', 'secret message', 'secret%20message'];

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) { passes++; } else { fails++; console.log('  FAIL', msg); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- static checks: every page ---------- */
const pages = [];
const walk = d => readdirSync(d).forEach(f => { const p = join(d, f); if (statSync(p).isDirectory()) { if (!['.git', 'node_modules', 'assets', 'tests'].includes(f)) walk(p); } else if (f === 'index.html') pages.push(p); });
walk(ROOT);
console.log(`Static checks on ${pages.length} pages`);
ok(GA_ID && /^G-[A-Z0-9]+$/.test(GA_ID), 'GA_ID is set in assets/consent.js');
const consentSrc = readFileSync(join(ROOT, 'assets/consent.js'), 'utf8');
ok(consentSrc.indexOf("'consent', 'default'") < consentSrc.indexOf('googletagmanager.com/gtag/js'), 'consent.js: consent default comes before the gtag.js loader');
ok(consentSrc.indexOf("'consent', 'default'") < consentSrc.indexOf("'config'"), 'consent.js: consent default comes before config');
const versions = new Set();
for (const p of pages) {
  const html = readFileSync(p, 'utf8'), rel = p.slice(ROOT.length);
  const head = html.slice(0, html.indexOf('</head>'));
  const scripts = [...head.matchAll(/<script[^>]*>/g)].map(m => m[0]);
  ok(scripts.length && /assets\/consent\.js/.test(scripts[0]) && !/defer|async/.test(scripts[0]), `${rel}: consent.js is the first script in <head> and loads synchronously`);
  ok(!/googletagmanager|gtag\(/.test(html), `${rel}: no second GA tag in the page`);
  ok(/data-cookie-settings/.test(html.slice(html.indexOf('<footer'))), `${rel}: footer has a Cookie settings link`);
  [...html.matchAll(/assets\/(?:styles\.css|site\.js|consent\.js)\?v=([0-9a-z]+)/g)].forEach(m => versions.add(m[1]));
}
ok(versions.size === 1, `all pages use one asset version (${[...versions].join(', ')})`);

/* ---------- browser checks ---------- */
let server = null, base = process.env.BASE;
if (!base) {
  server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  base = `http://127.0.0.1:${PORT}/`;
  await sleep(800);
}
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });

// Fresh incognito-like context per scenario. Requests to Google Analytics and to the lead endpoint are recorded and aborted.
async function newPage({ width = 1280, height = 900 } = {}) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width, height });
  const hits = [], leads = [], errors = [];
  await page.setRequestInterception(true);
  page.on('request', r => {
    const u = r.url();
    if (/google-analytics\.com|analytics\.google\.com|\/g\/collect|doubleclick\.net/.test(u)) { hits.push(u + (r.postData() ? '\n' + r.postData() : '')); return r.abort(); }
    if (/script\.google\.com/.test(u)) { leads.push(u); return r.abort(); }
    if (/^(mailto|tel|whatsapp):/.test(u)) return r.abort();
    r.continue();
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  // Links that leave the page (mailto, tel, wa.me, _blank) are tracked but not followed.
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (a && /^(mailto:|tel:|https?:\/\/wa\.me)/.test(a.getAttribute('href') || '')) e.preventDefault(); }, true);
    window.open = () => null;
  });
  return { ctx, page, hits, leads, errors };
}
const cookies = async page => (await page.cookies()).map(c => c.name);
const events = hits => hits.flatMap(h => [...h.matchAll(/[?&\n]en=([^&\n]+)/g)].map(m => decodeURIComponent(m[1])));
// A hit is the request URL plus, for batched hits, one line per event in the POST body: read the parameter from the line of that event.
const param = (hits, ev, key) => {
  for (const h of hits) for (const line of h.split('\n')) {
    if (!new RegExp(`(^|[?&])en=${ev}(&|$)`).test(line)) continue;
    const m = line.match(new RegExp(`(^|[?&])(?:ep|epn)\\.${key}=([^&]+)`)) || (key === 'currency' && line.match(/(^|[?&])(cu)=([^&]+)/));  // numbers go as epn., currency as cu
    return m ? decodeURIComponent(m[m.length - 1]) : null;
  }
  return null;
};
const adsConfigs = page => page.evaluate(() => (window.dataLayer || []).filter(a => a && a[0] === 'config' && /^AW-/.test(a[1])).length);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('allium_consent') || 'null'));

console.log('\nBrowser checks');
{ // 1. First visit: order of dataLayer pushes, banner shown, no cookies
  const { ctx, page, errors } = await newPage();
  await page.goto(base, { waitUntil: 'networkidle0' });
  const dl = await page.evaluate(() => (window.dataLayer || []).map(a => (a && typeof a.length === 'number') ? Array.prototype.slice.call(a, 0, 2).map(String) : ['object']));
  const iDefault = dl.findIndex(a => a[0] === 'consent' && a[1] === 'default'), iConfig = dl.findIndex(a => a[0] === 'config');
  ok(iDefault === 0, 'consent default is the first dataLayer push');
  ok(iConfig > iDefault, 'config comes after consent default');
  ok(await page.$eval('#ck', el => !el.hidden && getComputedStyle(el).display !== 'none'), 'banner is shown on first visit');
  ok((await page.$$eval('#ck .ck-btn:not([hidden])', bs => bs.map(b => b.textContent.trim()))).join('|') === 'Accept all|Reject all|Settings', 'banner has Accept all / Reject all / Settings');
  ok(!(await cookies(page)).some(n => n.startsWith('_ga')), 'no _ga cookie before a choice');
  ok(await page.$eval('#ck', el => el.getBoundingClientRect().height < innerHeight * 0.5), 'banner does not cover the screen (desktop)');
  ok(errors.length === 0, 'no console errors on first visit: ' + errors.join(' | '));
  await ctx.close();
}
{ // 2. Reject all
  const { ctx, page } = await newPage();
  await page.goto(base, { waitUntil: 'networkidle0' });
  await page.click('#ck [data-ck=reject]'); await sleep(1500);
  const c = await stored(page);
  ok(c && c.analytics === false && c.ads === false && typeof c.ts === 'number', 'Reject all stores {analytics:false, ads:false, ts}');
  ok(!(await cookies(page)).some(n => n.startsWith('_ga')), 'Reject all: no _ga cookie set');
  ok(await adsConfigs(page) === 0, 'Reject all: Google Ads tag is not configured');
  ok(await page.$eval('#ck', el => el.hidden), 'banner hidden after Reject all');
  await page.reload({ waitUntil: 'networkidle0' });
  ok(await page.$eval('#ck', el => el.hidden), 'banner stays hidden on the next load');
  ok(!(await cookies(page)).some(n => n.startsWith('_ga')), 'Reject all: still no _ga cookie after reload');
  await ctx.close();
}
{ // 3. Accept all → GA cookies
  const { ctx, page } = await newPage();
  await page.goto(base, { waitUntil: 'networkidle0' });
  await page.click('#ck [data-ck=accept]');
  let names = []; for (let i = 0; i < 20 && !names.some(n => n.startsWith('_ga')); i++) { await sleep(250); names = await cookies(page); }
  ok(names.includes('_ga') && names.includes('_ga_' + GA_ID.slice(2)), `Accept all sets _ga and _ga_${GA_ID.slice(2)} (got: ${names.join(', ') || 'none'})`);
  const c = await stored(page);
  ok(c && c.analytics === true && c.ads === true, 'Accept all stores {analytics:true, ads:true}');
  ok(await adsConfigs(page) === 1, 'Accept all: Google Ads tag is configured once');
  await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('allium_consent')); delete v.v; localStorage.setItem('allium_consent', JSON.stringify(v)); });
  await page.reload({ waitUntil: 'networkidle0' });
  ok(await page.$eval('#ck', el => !el.hidden) && await adsConfigs(page) === 0, 'a choice made under the old wording is ignored and the banner is shown again');
  await ctx.close();
}
{ // 4. Settings → analytics only; expired choice; footer link reopens
  const { ctx, page } = await newPage();
  await page.goto(base, { waitUntil: 'networkidle0' });
  await page.click('#ck [data-ck=settings]');
  ok(await page.$eval('#ck-set', el => !el.hidden), 'Settings opens the two switches');
  await page.click('#ck input[name=analytics]');
  await page.click('#ck [data-ck=save]'); await sleep(300);
  const c = await stored(page);
  ok(c && c.analytics === true && c.ads === false, 'Save stores {analytics:true, ads:false}');
  ok(await adsConfigs(page) === 0, 'analytics only: Google Ads tag is not configured');
  await page.evaluate(() => localStorage.setItem('allium_consent', JSON.stringify({ analytics: true, ads: true, v: 2, ts: Date.now() - 200 * 86400000 })));
  await page.reload({ waitUntil: 'networkidle0' });
  ok(await page.$eval('#ck', el => !el.hidden), 'banner is shown again when the choice is older than 6 months');
  await page.click('#ck [data-ck=reject]'); await sleep(200);
  await page.click('footer [data-cookie-settings]');
  ok(await page.$eval('#ck', el => !el.hidden), 'footer Cookie settings link reopens the banner');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('#ck [data-ck=accept]')), 'reopened banner moves focus to its first button');
  await ctx.close();
}
{ // 5. track() without gtag, and events with gtag
  const { ctx, page, hits, leads, errors } = await newPage();
  await page.goto(base + 'contact/?debug_mode=1', { waitUntil: 'networkidle0' });
  await page.click('#ck [data-ck=accept]'); await sleep(500);
  ok(await page.evaluate(() => { const g = window.gtag; delete window.gtag; let r; try { r = window.alliumTrack('probe', { a: 1 }); } catch (e) { r = 'threw'; } window.gtag = g; return r === false; }), 'track() returns false and does not throw without gtag');
  ok(await page.evaluate(() => { delete window.alliumTrackProbe; return (() => { try { window.alliumTrack(); return true; } catch (e) { return false; } })(); }), 'track() tolerates missing params');
  // clicks
  await page.click('footer a[href^="https://wa.me"]');
  await page.click('footer a[href^="mailto:"]');
  await page.click('footer a[href^="tel:"]');
  await page.click('.pcard a[href^="https://wa.me"]');
  // catalogue popup
  await page.click('[data-catalogue]'); await sleep(200);
  await page.type('#cat input[name=email]', 'test@example.com');
  await page.click('#cat .cat-form button[type=submit]'); await sleep(300);
  await page.click('#cat [data-cat-close]');
  // enquiry form, three steps
  await page.type('form.enq [name=email]', 'test@example.com');
  await page.select('form.enq [name=direction]', 'OEM · Nicotine Pouches');
  await page.click('form.enq [data-step="1"] [data-next]'); await sleep(200);
  await page.type('form.enq [name=name]', 'Test Person');
  await page.type('form.enq [name=company]', 'Test Co');
  await page.type('form.enq [name=phone]', '+372000');
  await page.click('form.enq [data-step="2"] [data-next]'); await sleep(200);
  await page.select('form.enq [name=volume]', '1 pallet · 11,760 cans');
  await page.type('form.enq [name=message]', 'secret message');
  await page.click('form.enq button[type=submit]'); await sleep(800);
  await page.click('form.enq button[type=submit]').catch(() => {}); await sleep(300);
  // gtag batches events and sends them a few seconds later: wait until the eight custom events have left the page (max 20 s)
  const WANT = ['whatsapp_click', 'email_click', 'phone_click', 'request_catalogue', 'form_start', 'form_step', 'generate_lead'];
  for (let i = 0; i < 40 && !WANT.every(w => events(hits).includes(w)); i++) await sleep(500);
  const ev = events(hits);
  if (process.env.DEBUG) { console.log('hits:', hits.length); hits.forEach((h, i) => console.log('--- hit', i, '\n' + decodeURIComponent(h).replace(/&/g, '\n  &'))); console.log('dataLayer events:', await page.evaluate(() => (window.dataLayer || []).filter(a => a && a[0] === 'event').map(a => a[1]))); console.log('errors:', errors); }
  ok(ev.includes('whatsapp_click') && param(hits, 'whatsapp_click', 'link_location') === 'footer' && param(hits, 'whatsapp_click', 'link_page') === '/contact/', 'whatsapp_click sent with link_location=footer and link_page');
  ok(ev.includes('email_click') && param(hits, 'email_click', 'link_location') === 'footer', 'email_click sent with link_location=footer');
  ok(ev.includes('phone_click'), 'phone_click sent');
  ok(hits.some(h => /en=whatsapp_click/.test(h) && /ep\.link_location=contact_card/.test(h)), 'whatsapp_click from the contact card has link_location=contact_card');
  ok(ev.includes('request_catalogue') && param(hits, 'request_catalogue', 'form_location') === 'catalogue_popup', 'request_catalogue sent with form_location=catalogue_popup');
  ok(ev.includes('form_start') && param(hits, 'form_start', 'form_location') === '/contact/' && param(hits, 'form_start', 'lead_direction') === 'OEM · Nicotine Pouches', 'form_start sent with form_location and lead_direction');
  ok(ev.includes('form_step') && param(hits, 'form_step', 'step') === '2', 'form_step sent with step=2');
  ok(ev.filter(e => e === 'generate_lead').length === 1, `generate_lead sent exactly once (got ${ev.filter(e => e === 'generate_lead').length})`);
  ok(param(hits, 'generate_lead', 'method') === 'mailto' && param(hits, 'generate_lead', 'currency') === 'EUR' && param(hits, 'generate_lead', 'lead_volume') === '1 pallet · 11,760 cans', 'generate_lead has method=mailto, currency=EUR, lead_volume');
  ok(await page.evaluate(() => (window.dataLayer || []).some(a => a && a[0] === 'config' && a[2] && a[2].debug_mode === true)), '?debug_mode=1 in the URL puts debug_mode:true into gtag config');
  ok(param(hits, 'whatsapp_click', 'debug_mode') === 'true', '?debug_mode=1 adds debug_mode to every event (DebugView)');
  const leak = PII.filter(p => hits.some(h => h.includes(p)));
  ok(leak.length === 0, 'no personal data in GA hits (leaked: ' + leak.join(', ') + ')');
  ok(leads.length >= 4, `lead endpoint was called for step1, step2, complete and catalogue (${leads.length} calls, all intercepted)`);
  ok(errors.length === 0, 'no console errors during the scenario: ' + errors.join(' | '));
  await ctx.close();
}
{ // 6. Mobile 390: banner size, no overflow
  const { ctx, page } = await newPage({ width: 390, height: 844 });
  await page.goto(base, { waitUntil: 'networkidle0' });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no horizontal overflow at 390px with the banner');
  ok(await page.$eval('#ck', el => el.getBoundingClientRect().height < innerHeight * 0.45), 'banner takes less than 45% of the mobile screen');
  ok(await page.$$eval('#ck .ck-btn:not([hidden])', bs => bs.every(b => b.getBoundingClientRect().height < 48)), 'the three buttons stay on one line each at 390px');
  await ctx.close();
}

await browser.close();
if (server) server.kill();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
