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
    if (!closed) setTimeout(() => { wa.hidden = false; requestAnimationFrame(() => wa.classList.add('on')); }, +wa.dataset.delay || 5000);
    wa.querySelector('.wa-x').addEventListener('click', () => {
      wa.classList.remove('on'); setTimeout(() => { wa.hidden = true; }, 250);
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
      const order = ['direction', 'name', 'company', 'email', 'phone', 'market', 'volume', 'wholesale', 'projectType', 'timing', 'spec', 'packaging', 'channels', 'lines', 'message'];
      const meta = ['intent', 'source', 'from', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
      const line = k => data[k] ? `${LABELS[k] || k}: ${data[k]}` : '';
      const body = order.map(line).filter(Boolean).join('\n') + '\n\n' + meta.map(line).filter(Boolean).join('\n');
      const subject = `Enquiry from alliumgroup.eu: ${data.direction || 'General'} · ${data.company || data.name || ''}`;
      const href = `mailto:${CFG.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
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

  const LABELS = { name: 'Contact name', company: 'Company / brand', email: 'Email address', direction: 'Enquiry about', market: 'Target market(s)', volume: 'Estimated volume', projectType: 'Your business', timing: 'Desired timing', spec: 'Product specification', packaging: 'Packaging requirements', wholesale: 'Expected wholesale volume', channels: 'Sales channels', lines: 'GARANT lines of interest', phone: 'Phone', message: 'Project', intent: 'Intent', source: 'Source page', from: 'Came from', utm_source: 'utm_source', utm_medium: 'utm_medium', utm_campaign: 'utm_campaign', utm_term: 'utm_term', utm_content: 'utm_content' };
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  document.querySelectorAll('form.enq').forEach(form => {
    const full = form.dataset.form === 'full';
    const el = n => form.elements[n];
    if (full) {
      el('intent').value = intent || 'quote';
      el('from').value = from;
    }
    UTM.forEach(k => { if (el(k) && utm[k]) el(k).value = utm[k]; });
    // prefill from intent (contact page) or the form's own intent (short forms)
    const map = (T.intents || {})[el('intent').value] || {};
    if (map.direction && el('direction')) el('direction').value = map.direction;
    if (map.projectType && el('projectType')) el('projectType').value = map.projectType;
    if (map.message && el('message') && !el('message').value) el('message').value = map.message;

    // OEM and GARANT distribution use different fields: hide (and disable) the ones that do not apply
    const GARANT = 'GARANT distribution';
    const isGarant = () => el('direction').value === GARANT;
    const toggle = () => {
      const g = isGarant();
      form.querySelectorAll('[data-only]').forEach(w => {
        const on = w.dataset.only === (g ? 'garant' : 'oem');
        w.hidden = !on;
        w.querySelectorAll('input,select,textarea').forEach(c => { c.disabled = !on; if (!on) { c.removeAttribute('aria-invalid'); const e = document.getElementById(c.id + '-err'); if (e) e.hidden = true; } });
      });
    };
    el('direction').addEventListener('change', toggle);
    toggle();

    const rules = [
      ['name', v => v.trim() !== '', T.validation.name],
      ['company', v => v.trim() !== '', T.validation.company],
      ['email', v => emailOk(v.trim()), T.validation.email],
      ['direction', v => v !== '', T.validation.direction],
      ['market', v => v.trim() !== '', T.validation.market],
      ...(full ? [['volume', v => isGarant() || v !== '', T.validation.volume], ['wholesale', v => !isGarant() || v.trim() !== '', T.validation.wholesale]] : []),
    ];
    const showErr = (name, msg) => {
      const f = el(name), e = document.getElementById(f.id + '-err');
      if (msg) { f.setAttribute('aria-invalid', 'true'); e.textContent = msg; e.hidden = false; }
      else { f.removeAttribute('aria-invalid'); e.textContent = ''; e.hidden = true; }
    };
    // clear an error as soon as the field becomes valid (on input, not on blur: a blur-time
    // layout shift can move the submit button away from the pointer and swallow the click)
    rules.forEach(([n, ok, msg]) => ['input', 'change'].forEach(evt => el(n).addEventListener(evt, () => { if (el(n).getAttribute('aria-invalid') && ok(el(n).value)) showErr(n, ''); })));
    rules.forEach(([n, ok, msg]) => el(n).addEventListener('blur', () => { if (el(n).getAttribute('aria-invalid') && !ok(el(n).value)) showErr(n, msg); }));

    let busy = false;
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (busy) return;
      let first = null;
      rules.forEach(([n, ok, msg]) => { const bad = !ok(el(n).value); showErr(n, bad ? msg : ''); if (bad && !first) first = el(n); });
      const out = form.querySelector('.fresult');
      if (first) { out.hidden = true; first.focus(); return; }

      const data = {};
      new FormData(form).forEach((v, k) => { data[k] = String(v).trim(); });
      busy = true;
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      const res = await submitEnquiry(data);
      busy = false; btn.disabled = false;

      out.classList.remove('warn', 'ok');
      if (res.status === 'preview') {
        const rows = Object.entries(data).filter(([, v]) => v).map(([k, v]) => `<dt>${esc(LABELS[k] || k)}</dt><dd>${esc(v)}</dd>`).join('');
        out.classList.add('warn');
        out.innerHTML = `<h3>${esc(T.previewDone)}</h3><p>${esc(T.previewSub)}</p><dl>${rows}</dl>`;
      } else if (res.status === 'mailto') {
        out.classList.add('ok');
        out.innerHTML = `<h3>${esc(T.mailtoDone)}</h3><p>${esc(T.mailtoSub)} <a href="mailto:${esc(CFG.contactEmail)}">${esc(CFG.contactEmail)}</a>.</p><pre class="mail-copy">${esc(res.body)}</pre><p><a class="mail-again" href="${esc(res.href)}">${esc(T.mailtoAgain)}</a></p>`;
      } else if (res.status === 'ok') {
        out.classList.add('ok'); out.innerHTML = `<h3>${esc(T.success)}</h3>`; form.reset();
      } else if (res.status === 'not-configured') {
        out.classList.add('warn'); out.innerHTML = `<h3>${esc(T.notConfigured)}</h3>`;
      } else {
        out.classList.add('warn'); out.innerHTML = `<h3>${esc(T.error + (CFG.contactEmail ? T.errorEmailSuffix : '.'))}</h3>`;
      }
      out.hidden = false; out.focus();
    });
  });
})();
