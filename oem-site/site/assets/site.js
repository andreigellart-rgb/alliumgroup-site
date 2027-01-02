(() => {
  'use strict';
  const CFG = window.SITE_CONFIG || { form: { mode: 'preview', endpoint: null }, forms: {} };
  const T = CFG.forms;
  document.documentElement.classList.add('js');

  /* ---------- mobile menu ---------- */
  const mb = document.querySelector('.menu-btn'), mn = document.getElementById('mnav');
  if (mb && mn) {
    const set = open => { mb.setAttribute('aria-expanded', String(open)); mn.hidden = !open; mb.querySelector('.menu-txt').textContent = open ? 'Close' : 'Menu'; };
    mb.addEventListener('click', () => set(mb.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !mn.hidden) { set(false); mb.focus(); } });
    window.addEventListener('resize', () => { if (window.innerWidth > 980 && !mn.hidden) set(false); });
  }

  /* ---------- WhatsApp chat bar ---------- */
  const wa = document.getElementById('wa');
  if (wa) {
    let closed = false;
    try { closed = sessionStorage.getItem('wa-closed') === '1'; } catch (e) {}
    const fab = document.getElementById('wa-fab');
    const showFab = () => { if (fab) { fab.hidden = false; requestAnimationFrame(() => fab.classList.add('on')); } };
    if (closed) showFab();
    else {
      const openBar = () => { wa.hidden = false; requestAnimationFrame(() => wa.classList.add('on')); };
      // On a page with the quick quote strip the bar waits until the visitor has scrolled past it, so it never covers the form.
      const strip = document.getElementById('quick-quote');
      const showBar = () => {
        if (!strip || !('IntersectionObserver' in window)) { openBar(); return; }
        new IntersectionObserver((es, io) => { if (es[0].boundingClientRect.bottom < 80) { io.disconnect(); openBar(); } }).observe(strip);
      };
      // If the cookie banner is still open, the chat bar waits until it is answered, so the two never overlap.
      setTimeout(() => { if (document.documentElement.classList.contains('ck-open')) document.addEventListener('allium:consent', showBar, { once: true }); else showBar(); }, +wa.dataset.delay || 5000);
    }
    wa.querySelector('.wa-x').addEventListener('click', () => {
      wa.classList.remove('on'); setTimeout(() => { wa.hidden = true; showFab(); }, 250);
      try { sessionStorage.setItem('wa-closed', '1'); } catch (e) {}
    });
  }

  /* ---------- gentle reveal ---------- */
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) {
    const els = document.querySelectorAll('.sec .sec-body > *, .facts-row, .intro .wrap > *');
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach(el => { el.classList.add('rv'); io.observe(el); });
  }

  /* ---------- enquiry handler: one interface, mode flag ---------- */
  // preview    → never sends; returns a local summary
  // production → requires endpoint; success only after the server confirms a stored ID
  async function submitEnquiry(data) {
    const mode = CFG.form && CFG.form.mode;
    if (mode === 'preview') return { status: 'preview' };
    if (mode === 'mailto') {
      // No server yet: open the visitor's email app with the enquiry ready to send.
      const order = ['direction', 'name', 'company', 'email', 'phone', 'market', 'volume', 'wholesale', 'launch', 'strength', 'flavour', 'packaging', 'found', 'message'];
      const meta = ['intent', 'source', 'from', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
      const line = k => data[k] ? `${LABELS[k] || k}: ${data[k]}` : '';
      const body = order.map(line).filter(Boolean).join('\n') + '\n\n' + meta.map(line).filter(Boolean).join('\n');
      const subject = `Enquiry from alliumgroup-oem.eu: ${data.direction || 'General'} · ${data.company || data.name || ''}`;
      const to = CFG.salesEmail || CFG.contactEmail;
      const cc = CFG.salesEmail ? `&cc=${encodeURIComponent(CFG.contactEmail)}` : '';
      const href = `mailto:${to}?subject=${encodeURIComponent(subject)}${cc}&body=${encodeURIComponent(body)}`;
      window.location.href = href;
      return { status: 'mailto', body, href };
    }
    if (mode !== 'production' || !CFG.form.endpoint) return { status: 'not-configured' };
    try {
      const r = await fetch(CFG.form.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const j = r.ok ? await r.json().catch(() => null) : null;
      return j && j.id ? { status: 'ok', id: j.id } : { status: 'error' };
    } catch (e) { return { status: 'error' }; }
  }

  /* ---------- intent / source / UTM ---------- */
  const qs = new URLSearchParams(location.search);
  let intent = qs.get('intent') || '', from = qs.get('from') || '';
  const hm = /^#([a-z-]+?)-from-([a-z-]+)$/.exec(location.hash || '');
  if (!intent && hm) { intent = hm[1]; from = hm[2]; }

  // UTM: taken from the landing URL and kept for this tab session only (no contact data is stored)
  const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  let utm = {};
  try { utm = JSON.parse(sessionStorage.getItem('utm') || '{}'); } catch (e) { utm = {}; }
  if (UTM.some(k => qs.get(k))) { utm = {}; UTM.forEach(k => { if (qs.get(k)) utm[k] = qs.get(k).slice(0, 120); }); try { sessionStorage.setItem('utm', JSON.stringify(utm)); } catch (e) {} }

  // Visit source for the enquiry notification: ad click, search, another site or direct. Kept for this tab session only.
  // Only the kind of source is kept, never the Google click ID itself and never the full address of the previous page.
  const visitSource = () => {
    const camp = (qs.get('gad_campaignid') || '').replace(/\D/g, '').slice(0, 20);
    if (['gclid', 'gbraid', 'wbraid'].some(k => qs.get(k))) return { name: 'Google Ads', camp };
    if (qs.get('utm_source')) return { name: [qs.get('utm_source'), qs.get('utm_medium')].filter(Boolean).join(' / ').slice(0, 80) };
    let host = '';
    try { host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) {}
    if (!host || host === location.hostname.replace(/^www\./, '')) return null;
    if (/^google\.[a-z.]+$/.test(host)) return { name: 'Google search' };
    if (/(^|\.)bing\.com$/.test(host)) return { name: 'Bing search' };
    return { name: host.slice(0, 80) };
  };
  let src = visitSource();
  try {
    if (src) sessionStorage.setItem('src', JSON.stringify(src));
    else src = JSON.parse(sessionStorage.getItem('src') || 'null');
  } catch (e) {}
  const withSource = from => [(src && src.name) || 'direct or unknown', from, src && src.camp ? 'campaign ' + src.camp : ''].filter(Boolean).join(' · ');

  const LABELS = { email: 'Email', direction: 'Enquiry about', name: 'Name', company: 'Company / brand', market: 'Target market(s)', phone: 'Phone / WhatsApp', volume: 'Estimated volume', wholesale: 'Expected wholesale volume', launch: 'Planned launch', strength: 'Nicotine strength', flavour: 'Flavours', packaging: 'Packaging', found: 'How they found us', message: 'Project', intent: 'Intent', source: 'Source page', from: 'Came from', utm_source: 'utm_source', utm_medium: 'utm_medium', utm_campaign: 'utm_campaign', utm_term: 'utm_term', utm_content: 'utm_content' };
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // Partial-lead hook. Sends only after the visitor presses Continue / Send, never while typing.
  // Off until CFG.form.leadEndpoint is set (see config.js). Nothing is kept in the browser.
  // Returns true when the request was handed to the browser (sendBeacon queued / fetch started).
  function sendLead(stage, data) {
    const url = CFG.form && CFG.form.leadEndpoint;
    if (!url || CFG.form.mode === 'preview') return false;
    const clean = {}; Object.keys(data).forEach(k => { if (data[k]) clean[k] = data[k]; });
    clean.from = withSource(clean.from);
    const body = JSON.stringify(Object.assign({ event: 'lead', stage, site: location.hostname.replace(/^www\./, ''), page: location.pathname }, clean));
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }))) return true;
      fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body });
      return true;
    } catch (e) { return false; }
  }

  /* ---------- analytics events (GA4; gtag and consent come from consent.js) ---------- */
  // Only event names and non-personal parameters go to GA: never a name, email, phone, company or message text.
  function track(name, params) {
    try {
      if (typeof window.gtag !== 'function') return false;
      const p = Object.assign({}, params || {});
      if (window.ALLIUM_CONSENT && window.ALLIUM_CONSENT.debug) p.debug_mode = true;
      window.gtag('event', name, p); return true;
    } catch (e) { return false; }
  }
  window.alliumTrack = track;
  // WhatsApp / email / phone clicks anywhere on the page. link_location: data-track-location on an ancestor, else the block the link sits in.
  const LOCS = [['[data-track-location]', el => el.dataset.trackLocation], ['.cat', 'catalogue_popup'], ['#wa-fab', 'wa_fab'], ['.wa', 'chat_bar'], ['.ftr', 'footer'], ['.pcard', 'contact_card'], ['.cinfo', 'contact_info'], ['.form-intro', 'form_intro'], ['.fresult', 'form_result'], ['[data-block="privacy"]', 'privacy'], ['.hdr', 'header'], ['.hero', 'hero']];
  const linkLocation = a => { for (const [sel, v] of LOCS) { const el = a.closest(sel); if (el) return typeof v === 'function' ? v(el) : v; } return 'body'; };
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    const h = a.getAttribute('href') || '';
    const name = /^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(h) ? 'whatsapp_click' : /^mailto:/i.test(h) ? 'email_click' : /^tel:/i.test(h) ? 'phone_click' : null;
    if (name) track(name, { link_location: linkLocation(a), link_page: location.pathname });
  });

  /* ---------- quick quote strip (home): hands over to the step form ---------- */
  document.querySelectorAll('form[data-quick-quote]').forEach(qq => {
    const main = document.querySelector('#brief form.enq');
    if (!main) return;
    const q = n => qq.elements[n];
    const err = (n, msg) => {
      const f = q(n), e = document.getElementById(f.id + '-err');
      if (msg) { f.setAttribute('aria-invalid', 'true'); e.textContent = msg; e.hidden = false; }
      else { f.removeAttribute('aria-invalid'); e.textContent = ''; e.hidden = true; }
    };
    ['direction', 'email'].forEach(n => ['input', 'change'].forEach(evt => q(n).addEventListener(evt, () => { if (q(n).getAttribute('aria-invalid')) err(n, ''); })));
    qq.addEventListener('submit', ev => {
      ev.preventDefault();
      const badDir = q('direction').value === '', badMail = !emailOk(q('email').value.trim());
      err('direction', badDir ? T.validation.direction : ''); err('email', badMail ? T.validation.email : '');
      if (badDir) { q('direction').focus(); return; }
      if (badMail) { q('email').focus(); return; }
      const m = n => main.elements[n];
      m('email').value = q('email').value.trim();
      m('direction').value = q('direction').value;
      m('direction').dispatchEvent(new Event('change'));
      if (q('volume').value) m('volume').value = q('volume').value;
      if (m('from')) m('from').value = 'quick-quote';
      // Same path as pressing Continue in step 1: the step-1 lead and form_start are sent there.
      main.querySelector('.fstep[data-step="1"] [data-next]').click();
      main.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  });

  document.querySelectorAll('form.enq').forEach(form => {
    const el = n => form.elements[n];
    const steps = [...form.querySelectorAll('.fstep')];
    const prog = form.querySelector('.fprog');
    const leadId = newId();
    let cur = 1;

    if (el('source').value === 'contact') { el('intent').value = intent || el('intent').value || 'quote'; el('from').value = from; }
    UTM.forEach(k => { if (el(k) && utm[k]) el(k).value = utm[k]; });
    const map = (T.intents || {})[el('intent').value] || {};
    if (map.direction && el('direction')) el('direction').value = map.direction;
    if (map.message && el('message') && !el('message').value) el('message').value = map.message;

    // OEM vs GARANT distribution: show the matching volume field
    const isGarant = () => el('direction').value === 'GARANT Nootropic Strips distribution';
    const kind = () => isGarant() ? 'garant' : (el('direction').value === 'Other question' ? 'other' : 'oem');
    const toggle = () => form.querySelectorAll('[data-only]').forEach(w => {
      const on = w.dataset.only === kind();
      w.hidden = !on; w.querySelectorAll('input,select,textarea').forEach(c => { c.disabled = !on; });
    });
    el('direction').addEventListener('change', toggle); toggle();

    const RULES = {
      1: [['email', v => emailOk(v.trim()), T.validation.email], ['direction', v => v !== '', T.validation.direction]],
      2: [['name', v => v.trim() !== '', T.validation.name], ['company', v => v.trim() !== '', T.validation.company]],
      3: [],
    };
    const showErr = (name, msg) => {
      const f = el(name), e = document.getElementById(f.id + '-err');
      if (msg) { f.setAttribute('aria-invalid', 'true'); e.textContent = msg; e.hidden = false; }
      else { f.removeAttribute('aria-invalid'); e.textContent = ''; e.hidden = true; }
    };
    Object.values(RULES).flat().forEach(([n, ok]) => ['input', 'change'].forEach(evt => el(n).addEventListener(evt, () => { if (el(n).getAttribute('aria-invalid') && ok(el(n).value)) showErr(n, ''); })));
    const valid = n => {
      let first = null;
      RULES[n].forEach(([k, ok, msg]) => { const bad = !ok(el(k).value); showErr(k, bad ? msg : ''); if (bad && !first) first = el(k); });
      if (first) first.focus();
      return !first;
    };
    const collect = () => { const d = { leadId }; new FormData(form).forEach((v, k) => { d[k] = String(v).trim(); }); return d; };

    const go = (n, focus = true) => {
      cur = n;
      steps.forEach(s => { s.hidden = +s.dataset.step !== n; });
      if (prog) {
        prog.querySelector('b').textContent = n;
        prog.querySelectorAll('li').forEach((li, i) => { li.classList.toggle('on', i < n); li.classList.toggle('now', i === n - 1); });
      }
      if (focus) {
        const f = steps[n - 1].querySelector('input:not([disabled]),select:not([disabled]),textarea');
        if (f) f.focus({ preventScroll: true });
        const top = form.getBoundingClientRect().top;
        if (top < 0 || top > innerHeight * 0.6) form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
    };
    form.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => {
      if (!valid(cur)) return;
      const d = collect();
      if (sendLead(cur === 1 ? 'step1' : 'step2', d)) {
        if (cur === 1) track('form_start', { form_location: location.pathname, lead_direction: d.direction || '(not set)' });
        else track('form_step', { form_location: location.pathname, step: 2 });
      }
      go(cur + 1);
    }));
    form.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => go(cur - 1)));
    // Enter in a text field moves to the next step instead of submitting early
    form.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && cur < 3) { e.preventDefault(); steps[cur - 1].querySelector('[data-next]').click(); }
    });

    let busy = false, leadTracked = false;
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (busy) return;
      if (cur < 3) { steps[cur - 1].querySelector('[data-next]').click(); return; }
      for (const n of [1, 2]) if (!RULES[n].every(([k, ok]) => ok(el(k).value))) { go(n, false); valid(n); return; }
      const data = collect();
      busy = true;
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      // The lead endpoint only shows the fields it knows, so the newer step 3 answers also travel at the top of "message".
      const extra = ['launch', 'strength', 'flavour', 'packaging', 'found'].filter(k => data[k]).map(k => `${LABELS[k]}: ${data[k]}`);
      sendLead('complete', Object.assign({}, data, { message: extra.concat(data.message || []).join('\n') }));
      const res = await submitEnquiry(data);
      busy = false; btn.disabled = false;
      // generate_lead once per enquiry: in mailto mode when the email opens, in production mode only after the server confirmed.
      if ((res.status === 'mailto' || res.status === 'ok') && !leadTracked) {
        leadTracked = true;
        const lp = { form_location: location.pathname, lead_direction: data.direction || '(not set)', currency: 'EUR', value: 1 };
        if (data.volume) lp.lead_volume = data.volume;
        if (data.projectType) lp.project_type = data.projectType;
        if (res.status === 'mailto') lp.method = 'mailto';
        track('generate_lead', lp);
      }

      const out = form.querySelector('.fresult');
      out.classList.remove('warn', 'ok');
      if (res.status === 'preview') {
        const rows = Object.entries(data).filter(([k, v]) => v && k !== 'leadId').map(([k, v]) => `<dt>${esc(LABELS[k] || k)}</dt><dd>${esc(v)}</dd>`).join('');
        out.classList.add('warn');
        out.innerHTML = `<h3>${esc(T.previewDone)}</h3><p>${esc(T.previewSub)}</p><dl>${rows}</dl>`;
      } else if (res.status === 'mailto') {
        out.classList.add('ok');
        out.innerHTML = `<h3>${esc(T.mailtoDone)}</h3><p>${esc(T.mailtoSub)} <a href="mailto:${esc(CFG.salesEmail || CFG.contactEmail)}">${esc(CFG.salesEmail || CFG.contactEmail)}</a>.</p><pre class="mail-copy">${esc(res.body)}</pre><p><a class="mail-again" href="${esc(res.href)}">${esc(T.mailtoAgain)}</a></p>`;
      } else if (res.status === 'ok') {
        out.classList.add('ok'); out.innerHTML = `<h3>${esc(T.success)}</h3>`;
        steps.forEach(s => { s.hidden = true; }); if (prog) prog.hidden = true;
      } else if (res.status === 'not-configured') {
        out.classList.add('warn'); out.innerHTML = `<h3>${esc(T.notConfigured)}</h3>`;
      } else {
        out.classList.add('warn'); out.innerHTML = `<h3>${esc(T.error + (CFG.contactEmail ? T.errorEmailSuffix : '.'))}</h3>`;
      }
      out.hidden = false; out.focus();
    });
  });

  /* ---------- catalogue dialog (home hero, /kordula/, /contact/) ---------- */
  // Collects an email before opening the factory presentation. The contact goes to the same
  // lead endpoint as the enquiry form (stage "catalogue"); the PDF opens in a new tab.
  const cat = document.getElementById('cat');
  if (cat && typeof cat.showModal === 'function') {
    const cform = cat.querySelector('.cat-form'), cdone = cat.querySelector('.cat-done'), calt = cat.querySelector('.cat-alt');
    const cemail = cform.elements.email, cerr = cat.querySelector('#cat-email-err');
    const catId = newId();
    const cshow = m => { cerr.textContent = m; cerr.hidden = !m; cemail.setAttribute('aria-invalid', m ? 'true' : 'false'); };
    document.querySelectorAll('[data-catalogue]').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); cat.showModal(); setTimeout(() => { if (!cform.hidden) cemail.focus({ preventScroll: true }); }, 50);
    }));
    cat.querySelectorAll('[data-cat-close]').forEach(b => b.addEventListener('click', () => cat.close()));
    cat.addEventListener('click', e => { if (e.target === cat) cat.close(); });
    cemail.addEventListener('input', () => { if (cemail.getAttribute('aria-invalid') === 'true' && emailOk(cemail.value.trim())) cshow(''); });
    cform.addEventListener('submit', e => {
      e.preventDefault();
      const v = cemail.value.trim();
      if (!emailOk(v)) { cshow((T.validation || {}).email || 'Please enter a valid email address.'); cemail.focus(); return; }
      const mobile = matchMedia('(max-width:640px)').matches;
      const file = mobile ? '/assets/docs/kordula-presentation-mobile.pdf' : '/assets/docs/kordula-presentation.pdf';
      const queued = sendLead('catalogue', { leadId: catId, email: v, intent: 'catalogue', source: location.pathname.replace(/\//g, '') || 'home', direction: 'Catalogue download', message: 'Requested the KORDULA factory presentation (PDF' + (mobile ? ', mobile version' : '') + ')' });
      if (queued) track('request_catalogue', { form_location: 'catalogue_popup' });
      window.open(file, '_blank', 'noopener');
      cform.hidden = true; calt.hidden = true; cdone.hidden = false; cdone.focus();
    });
  }

  /* ---------- cookie banner (Consent Mode v2; storage and gtag calls live in consent.js) ---------- */
  const CK = window.ALLIUM_CONSENT;
  if (CK && CK.id) {
    const root = document.documentElement;
    const box = document.createElement('aside');
    box.className = 'ck'; box.id = 'ck'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'ck-h'); box.setAttribute('aria-describedby', 'ck-p');
    box.innerHTML = '<div class="ck-in"><p class="mono ck-k" id="ck-h">Cookies</p>'
      + '<p id="ck-p">We use cookies for analytics, to measure our advertising and to show our ads to people who have visited this site. Nothing is set until you choose. <a href="/privacy/#cookies">Privacy Notice</a></p>'
      + '<div class="ck-set" id="ck-set" hidden>'
      + '<label class="ck-opt"><input type="checkbox" role="switch" name="analytics"><span><b>Analytics</b><small>Google Analytics: visits and pages viewed, as anonymous statistics.</small></span></label>'
      + '<label class="ck-opt"><input type="checkbox" role="switch" name="ads"><span><b>Advertising</b><small>Measuring our advertising and showing our ads to people who have visited this site.</small></span></label>'
      + '</div><div class="ck-btns">'
      + '<button type="button" class="ck-btn" data-ck="accept">Accept all</button>'
      + '<button type="button" class="ck-btn" data-ck="reject">Reject all</button>'
      + '<button type="button" class="ck-btn" data-ck="settings" aria-expanded="false" aria-controls="ck-set">Settings</button>'
      + '<button type="button" class="ck-btn" data-ck="save" hidden>Save</button></div></div>';
    document.body.appendChild(box);
    const set = box.querySelector('.ck-set'), bSet = box.querySelector('[data-ck=settings]'), bSave = box.querySelector('[data-ck=save]');
    const cb = n => box.querySelector('input[name=' + n + ']');
    const open = focus => {
      const c = CK.read();
      cb('analytics').checked = !!(c && c.analytics); cb('ads').checked = !!(c && c.ads);
      set.hidden = true; bSet.hidden = false; bSet.setAttribute('aria-expanded', 'false'); bSave.hidden = true;
      box.hidden = false; root.classList.add('ck-open');
      if (focus) box.querySelector('[data-ck=accept]').focus();
    };
    const choose = c => { CK.save(c); box.hidden = true; root.classList.remove('ck-open'); document.dispatchEvent(new CustomEvent('allium:consent')); };
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-ck]'); if (!b) return;
      const k = b.dataset.ck;
      if (k === 'accept') choose({ analytics: true, ads: true });
      else if (k === 'reject') choose({ analytics: false, ads: false });
      else if (k === 'settings') { set.hidden = false; bSet.hidden = true; bSet.setAttribute('aria-expanded', 'true'); bSave.hidden = false; cb('analytics').focus(); }
      else if (k === 'save') choose({ analytics: cb('analytics').checked, ads: cb('ads').checked });
    });
    document.querySelectorAll('[data-cookie-settings]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); open(true); }));
    if (!CK.read()) open(false);
  }

  /* ---------- blog: "Contents" built from the article's H2s (shown when there are 3 or more) ---------- */
  const tocEl = document.querySelector('.toc'), postBody = document.querySelector('.post-body');
  if (tocEl && postBody) {
    const hs = [...postBody.querySelectorAll('h2')];
    if (hs.length >= 3) {
      const ol = tocEl.querySelector('ol');
      hs.forEach(h => {
        if (!h.id) { let id = h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section'; while (document.getElementById(id)) id += '-2'; h.id = id; }
        const li = document.createElement('li'), a = document.createElement('a'); a.href = '#' + h.id; a.textContent = h.textContent; li.appendChild(a); ol.appendChild(li);
      });
      tocEl.hidden = false;
    }
  }
})();
