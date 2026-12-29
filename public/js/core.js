/* Valore Top Up — customer app core: helpers, API, chrome, router, shared widgets */
window.V = window.V || {};
(function (V) {
  'use strict';

  V.views = {}; // view renderers register themselves here (home-wallet.js, history-support.js, shop.js)

  /* ------------------------------------------------------------------ */
  /* helpers                                                             */
  /* ------------------------------------------------------------------ */
  const $ = (V.$ = (sel, root) => (root || document).querySelector(sel));
  const $$ = (V.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel)));
  const esc = (V.esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const naira0 = (V.naira0 = (n) => '₦' + Number(n || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 }));
  const naira = (V.naira = (n) => '₦' + Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const fmtKobo = (V.fmtKobo = (k) => naira(Number(k || 0) / 100));
  const fmtDate = (V.fmtDate = (ts) => new Date(ts).toLocaleString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
  const fmtShort = (V.fmtShort = (ts) => new Date(ts).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));

  const normNG = (V.normNG = (v) => {
    let d = String(v || '').replace(/\D/g, '');
    if (d.length === 13 && d.startsWith('234')) d = '0' + d.slice(3);
    if (d.length === 14 && d.startsWith('0234')) d = '0' + d.slice(4);
    return d;
  });
  const validNgPhone = (V.validNgPhone = (v) => /^0[789][01]\d{8}$/.test(normNG(v)));
  const validEmail = (V.validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()));
  const money = (V.money = (v) => {
    const s = String(v == null ? '' : v).replace(/[,₦\s]/g, '');
    if (s === '') return NaN;
    return Number(s);
  });

  /* ------------------------------------------------------------------ */
  /* icons (inline SVG, stroke = currentColor)                           */
  /* ------------------------------------------------------------------ */
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>',
    shop: '<path d="M6 2 4 6v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6l-2-4z"/><path d="M4 6h16"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2"/><path d="M3 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 10h-5a2 2 0 0 0 0 4h5z"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    support: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/>',
    wifi: '<path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><path d="M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r="1"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    tv: '<rect x="2" y="7" width="20" height="13" rx="2"/><path d="m17 2-5 5-5-5"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/><path d="M12 8v13"/><path d="M12 8S10.5 3 8 3a2.5 2.5 0 0 0 0 5zM12 8s1.5-5 4-5a2.5 2.5 0 0 1 0 5z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bank: '<path d="m3 10 9-6 9 6"/><path d="M5 10v9h14v-9"/><path d="M3 21h18"/><path d="M9 21v-5h6v5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/>',
  };
  V.icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.receipt}</svg>`;

  const TYPE_LABEL = (V.TYPE_LABEL = {
    airtime: 'Airtime', data: 'Data', electricity: 'Electricity', cable: 'Cable TV',
    giftcard: 'Gift card sale', funding: 'Wallet funding', promo: 'Promo bonus', adjustment: 'Wallet adjustment',
  });
  const TYPE_ICON = { airtime: 'phone', data: 'wifi', electricity: 'bolt', cable: 'tv', giftcard: 'gift', funding: 'bank', promo: 'gift', adjustment: 'wallet' };
  const DETAIL_LABELS = (V.DETAIL_LABELS = {
    network: 'Network', phone: 'Phone number', amountNaira: 'Amount', planId: 'Plan', size: 'Data size', validity: 'Validity',
    disco: 'Electricity company', meterNumber: 'Meter number', valueKobo: 'Token value', feeKobo: 'Service fee',
    provider: 'Provider', smartcardNumber: 'Smartcard / IUC', packageName: 'Package', packageId: 'Package',
    period: 'Period', brand: 'Brand', region: 'Region', currency: 'Currency', faceValue: 'Face value',
    rateNaira: 'Rate (₦ per unit)', quantity: 'Quantity', format: 'Format', cardCode: 'Card code',
    reference: 'Reference', method: 'Method', note: 'Note', code: 'Promo code',
  });
  V.statusText = (s) => String(s || '').replace(/^\w/, (c) => c.toUpperCase());

  V.detailRows = (tx) => {
    const rows = [
      ['Transaction ID', 'TX-' + String(tx.id).padStart(6, '0')],
      ['Type', TYPE_LABEL[tx.type] || tx.type],
      ['Recorded', fmtDate(tx.createdAt)],
    ];
    if (tx.updatedAt && tx.updatedAt !== tx.createdAt) rows.push(['Last updated', fmtDate(tx.updatedAt)]);
    const d = tx.details || {};
    for (const key of Object.keys(d)) {
      if (key === 'planId' || key === 'packageId' || key === 'fileName' || key === 'photoUrl') continue; // internal fields
      let v = d[key];
      if (v == null || v === '') continue;
      if (key === 'valueKobo' || key === 'feeKobo') v = fmtKobo(v);
      else if (key === 'amountNaira' || key === 'rateNaira') v = naira0(v);
      else if (key === 'faceValue' && d.currency) v = `${v} ${d.currency}`;
      rows.push([DETAIL_LABELS[key] || key, String(v)]);
    }
    if (tx.token) rows.push(['Meter token', tx.token]);
    return rows;
  };

  V.txCard = (tx, opts) => {
    opts = opts || {};
    const rows = V.detailRows(tx);
    const canAgain = ['airtime', 'data', 'electricity', 'cable'].includes(tx.type) && opts.again !== false;
    const ref = 'TX-' + String(tx.id).padStart(6, '0');
    return `<article class="tx-card">
      <div class="tx-main">
        <div class="mini-ico">${V.icon(TYPE_ICON[tx.type] || 'receipt')}</div>
        <div class="grow">
          <div class="t">${esc(tx.description || TYPE_LABEL[tx.type] || tx.type)}</div>
          <div class="s">${esc(fmtDate(tx.createdAt))} · Ref ${esc(ref)}</div>
        </div>
        <div class="right">
          <div class="amt ${tx.direction === 'credit' ? 'credit' : 'debit'}">${tx.direction === 'credit' ? '+' : '−'}${esc(fmtKobo(tx.amountKobo))}</div>
          <span class="badge ${esc(tx.status)}">${esc(V.statusText(tx.status))}</span>
        </div>
      </div>
      <details class="tx-more">
        <summary>Details &amp; receipt</summary>
        <div class="tx-details">
          ${rows.map((r) => `<div><span class="dk">${esc(r[0])}</span>${esc(r[1])}</div>`).join('')}
        </div>
        <div class="tx-actions">
          <button class="btn btn-sm btn-soft" type="button" data-action="receipt" data-id="${tx.id}">${V.icon('download')} Receipt</button>
          ${canAgain ? `<button class="btn btn-sm btn-ghost" type="button" data-action="again" data-id="${tx.id}">${V.icon('refresh')} Buy again</button>` : ''}
        </div>
      </details>
    </article>`;
  };

  /* ------------------------------------------------------------------ */
  /* state                                                               */
  /* ------------------------------------------------------------------ */
  const state = (V.state = {
    boot: null,
    me: { role: null },
    overview: null,
    messages: null,
    view: 'home',
    shopTab: 'airtime',
    authMode: 'login',
    authMsg: '',
    returnView: null,
    lastResult: null,
    fundingResult: null,
    historySearch: '',
    historyType: '',
    supportDraft: '',
    pollTimer: null,
    shop: {
      net: '', phone: '', amount: '', pin: '',
      dataNet: '', planId: '', dataPhone: '',
      disco: '', elecState: '', meter: '', elecAmt: '',
      cableProv: '', pkgId: '', smartcard: '',
      gBrand: 'Apple / iTunes', gRegion: 'US', gCustomRegion: '', gCustomBrand: '', gCurrency: 'USD', gCustomCurrency: '',
      gFace: '', gRate: '', gQty: '1', gFormat: 'E-code', gCode: '', photo: '', photoName: '',
    },
  });

  /* ------------------------------------------------------------------ */
  /* API helper                                                          */
  /* ------------------------------------------------------------------ */
  V.api = async (method, path, body) => {
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
      opts.headers['content-type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch(path, opts);
    } catch (e) {
      const err = new Error('Could not reach the server. Check your internet connection and try again.');
      err.network = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* non-JSON */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Something went wrong (error ${res.status}). Please try again.`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  };

  /* ------------------------------------------------------------------ */
  /* small UI utilities                                                  */
  /* ------------------------------------------------------------------ */
  V.toast = (msg, type) => {
    const wrap = $('#toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type === 'err' ? 'err' : type === 'ok' ? 'ok' : '');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, 3600);
    setTimeout(() => el.remove(), 4000);
  };

  V.confirmDialog = (opts) => new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'modal-backdrop';
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cm-title">
      <h3 id="cm-title">${esc(opts.title || 'Please confirm')}</h3>
      <p class="muted">${opts.html || esc(opts.message || '')}</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-cm="no">${esc(opts.cancelText || 'Cancel')}</button>
        <button class="btn ${opts.danger ? 'btn-danger' : ''}" type="button" data-cm="yes">${esc(opts.confirmText || 'Confirm')}</button>
      </div>
    </div>`;
    const done = (val) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(val); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    back.addEventListener('click', (e) => {
      if (e.target === back) done(false);
      const b = e.target.closest('[data-cm]');
      if (b) done(b.dataset.cm === 'yes');
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
    const yes = back.querySelector('[data-cm="yes"]');
    if (yes) yes.focus();
  });

  V.copyText = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      throw new Error('no clipboard');
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (e2) { return false; }
    }
  };

  V.setBusy = (btn, busy, busyText) => {
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.label) btn.dataset.label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = busyText || 'Please wait…';
    } else {
      btn.disabled = false;
      if (btn.dataset.label) { btn.innerHTML = btn.dataset.label; delete btn.dataset.label; }
    }
  };

  V.showError = (sel, msg) => {
    const box = typeof sel === 'string' ? $(sel) : sel;
    if (!box) { if (msg) V.toast(msg, 'err'); return; }
    box.innerHTML = msg ? `<div class="alert alert-error" role="alert">${esc(msg)}</div>` : '';
  };

  V.downloadFile = (name, content, mime) => {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  V.csvDownload = (name, headers, rows) => {
    const cell = (v) => {
      const s = v == null ? '' : String(v);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [headers.map(cell).join(',')].concat(rows.map((r) => r.map(cell).join(',')));
    V.downloadFile(name, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };

  /* ------------------------------------------------------------------ */
  /* theme                                                               */
  /* ------------------------------------------------------------------ */
  const storage = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };
  V.storage = storage;
  V.applyTheme = () => {
    const t = storage.get('valore-theme') === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    const btn = $('#theme-toggle');
    if (btn) {
      btn.innerHTML = V.icon(t === 'dark' ? 'sun' : 'moon');
      btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
  };
  V.toggleTheme = () => {
    storage.set('valore-theme', storage.get('valore-theme') === 'light' ? 'dark' : 'light');
    V.applyTheme();
  };

  /* ------------------------------------------------------------------ */
  /* account helpers                                                     */
  /* ------------------------------------------------------------------ */
  V.acct = () => (state.me && state.me.role === 'customer' ? state.me.account : null);
  V.isCustomer = () => !!V.acct();

  V.updateAccount = (account) => {
    if (!account) return;
    state.me = { role: 'customer', account };
    if (state.overview) state.overview.account = account;
  };

  V.loadOverview = async () => {
    if (!V.isCustomer()) { state.overview = null; return; }
    try {
      const o = await V.api('GET', '/api/me/overview');
      state.overview = o;
      if (o.account) state.me = { role: 'customer', account: o.account };
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        state.me = { role: null };
        state.overview = null;
      } else {
        V.toast(e.message, 'err');
      }
    }
  };

  V.refreshAccount = async () => {
    await V.loadOverview();
    V.updateChrome();
  };

  /* ------------------------------------------------------------------ */
  /* chrome (header, tabs, announcement)                                 */
  /* ------------------------------------------------------------------ */
  const TABS = [
    ['home', 'Home', 'home'],
    ['shop', 'Shop', 'shop'],
    ['wallet', 'Wallet', 'wallet'],
    ['history', 'History', 'history'],
    ['support', 'Support', 'support'],
  ];

  V.updateChrome = () => {
    const tabsEl = $('#tabs');
    if (tabsEl) {
      tabsEl.innerHTML = TABS.map(([id, label, ico]) =>
        `<button class="tab-btn" type="button" data-nav="${id}" aria-label="${label} tab" ${state.view === id ? 'aria-current="page"' : ''}>${V.icon(ico)}<span>${label}</span></button>`
      ).join('');
    }
    const authEl = $('#auth-area');
    if (authEl) {
      const a = V.acct();
      if (a) {
        const initials = String(a.name || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
        authEl.innerHTML = `<span class="user-chip" title="${esc(a.name)} · Customer No. ${a.customerNumber}"><span class="avatar">${esc(initials)}</span><span class="nm">${esc(a.name.split(' ')[0])}</span></span>
          <button class="icon-btn" type="button" data-action="signout" aria-label="Sign out" title="Sign out">${V.icon('logout')}</button>`;
      } else if (state.me && state.me.role === 'owner') {
        authEl.innerHTML = `<a class="btn btn-sm btn-soft" href="/admin">Admin console</a><button class="icon-btn" type="button" data-action="signout" aria-label="Sign out" title="Sign out">${V.icon('logout')}</button>`;
      } else {
        authEl.innerHTML = `<button class="btn btn-sm btn-ghost" type="button" data-auth="login">Log in</button><button class="btn btn-sm" type="button" data-auth="signup">Sign up</button>`;
      }
    }
    V.applyTheme();
    // announcement banner
    const slot = $('#announce-slot');
    if (slot) {
      const msg = state.boot && state.boot.settings ? String(state.boot.settings.announcement || '').trim() : '';
      let dismissed = '';
      try { dismissed = sessionStorage.getItem('valore-announce-dismissed') || ''; } catch (e) { /* ignore */ }
      if (msg && dismissed !== msg) {
        slot.innerHTML = `<div class="announce" role="region" aria-label="Announcement"><span>${esc(msg)}</span><button type="button" data-action="dismiss-announce" aria-label="Dismiss announcement">×</button></div>`;
      } else {
        slot.innerHTML = '';
      }
    }
  };

  V.stopPoll = () => {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  };

  /* ------------------------------------------------------------------ */
  /* router                                                              */
  /* ------------------------------------------------------------------ */
  V.nav = (view, opts) => {
    opts = opts || {};
    V.stopPoll();
    if (opts.tab) state.shopTab = opts.tab;
    const protectedViews = ['wallet', 'history'];
    if (protectedViews.includes(view) && !V.isCustomer()) {
      state.returnView = view;
      state.view = 'auth';
      state.authMode = 'login';
      state.authMsg = '';
    } else {
      state.view = view;
    }
    if (view !== 'shop' && state.view !== 'shop') state.lastResult = null;
    if (view !== 'wallet' && state.view !== 'wallet') state.fundingResult = null;
    V.render();
    window.scrollTo({ top: 0, behavior: 'auto' });
    const main = $('#view');
    if (main) main.focus({ preventScroll: true });
  };

  V.render = () => {
    if (!state.boot) return;
    V.updateChrome();
    const el = $('#view');
    const fn = V.views[state.view] || V.views.home;
    fn(el);
  };

  /* ------------------------------------------------------------------ */
  /* price list blocks (used on Home and guest Shop)                     */
  /* ------------------------------------------------------------------ */
  V.catalogBody = (tab) => {
    const b = state.boot;
    const c = b.catalog;
    if (tab === 'airtime') {
      return c.networks.map((n) => {
        const l = b.networkLimits[n];
        return `<div class="rate-row"><span>${esc(n)} airtime</span><b>${esc(naira0(l.min))} – ${esc(naira0(l.max))}</b></div>`;
      }).join('');
    }
    if (tab === 'data') {
      return c.plans.map((p) => `<div class="rate-row"><span>${esc(p.network)} ${esc(p.size)} · ${esc(p.validity)}</span><b>${esc(naira0(p.priceNaira))}</b></div>`).join('');
    }
    if (tab === 'electricity') {
      const fee = b.settings.electricityFeePercent;
      const byDisco = {};
      for (const st of Object.keys(b.stateDisco)) {
        const d = b.stateDisco[st];
        if (!byDisco[d]) byDisco[d] = [];
        byDisco[d].push(st === 'Federal Capital Territory (Abuja)' ? 'FCT' : st);
      }
      const notes = b.discoAreaNotes || {};
      return `<p class="small muted" style="padding:8px 0">Tokens from ${esc(naira0(500))}. A ${esc(fee)}% service fee is added to every token purchase and shown before you pay. Pick your state and we'll choose the company that serves it — or choose the company yourself below.</p>` +
        c.discos.map((d) => {
          const st = byDisco[d] || [];
          const areas = st.length ? st.join(', ') : (notes[d] || '');
          return `<div class="rate-row"><span><b style="color:var(--text)">${esc(d)}</b>${areas ? `<br><small class="muted">${esc(areas)}</small>` : ''}${st.length && notes[d] ? `<br><small class="muted">${esc(notes[d])}</small>` : ''}</span></div>`;
        }).join('');
    }
    if (tab === 'cable') {
      return c.cablePackages.map((p) => `<div class="rate-row"><span>${esc(p.provider)} ${esc(p.name)} · ${esc(p.period)}</span><b>${esc(naira0(p.priceNaira))}</b></div>`).join('');
    }
    if (tab === 'giftcard') {
      const popular = ['US', 'UK', 'EU', 'Canada', 'Australia', 'UAE', 'South Africa', 'Ghana', 'Kenya', 'China', 'Japan', 'India'];
      const rows = popular.filter((k) => b.giftCountries[k]).map((k) => `<div class="rate-row"><span>${esc(k)}</span><b>${esc(b.giftCountries[k])}</b></div>`).join('');
      const total = Object.keys(b.giftCountries).length;
      return `<p class="small muted" style="padding:8px 0">We buy gift cards from ${esc(total)} countries in ${esc(new Set(Object.values(b.giftCountries)).size)}+ currencies. You agree the rate with the shop — the naira payout is added to your wallet after the card is checked and marked paid.</p>${rows}`;
    }
    return '';
  };

  const CAT_LABELS = { airtime: 'Airtime', data: 'Data', electricity: 'Electricity', cable: 'Cable TV', giftcard: 'Gift cards' };
  V.CAT_LABELS = CAT_LABELS;

  V.catalogDetails = () => ['airtime', 'data', 'electricity', 'cable', 'giftcard'].map((tab) =>
    `<details class="rates"><summary>${esc(CAT_LABELS[tab])} prices</summary><div class="rates-body">${V.catalogBody(tab)}</div></details>`
  ).join('');

  /* ------------------------------------------------------------------ */
  /* receipts & CSV                                                      */
  /* ------------------------------------------------------------------ */
  V.buildReceipt = (tx) => {
    const a = V.acct();
    const s = state.boot.settings;
    const rows = V.detailRows(tx);
    const pad = (k, v) => k.padEnd(16, ' ') + ': ' + v;
    const lines = [
      'VALORE TOP UP',
      'Transaction receipt',
      '----------------------------------------',
      pad('Customer', a ? `${a.name} (Customer No. ${a.customerNumber})` : ''),
      pad('Description', tx.description || ''),
      pad('Amount', fmtKobo(tx.amountKobo)),
      pad('Direction', tx.direction === 'credit' ? 'Money in' : 'Money out'),
      pad('Status', V.statusText(tx.status)),
      '----------------------------------------',
    ].concat(rows.map((r) => pad(r[0], r[1])));
    lines.push('----------------------------------------', `Questions? ${s.supportEmail}${s.supportPhone ? ' · ' + s.supportPhone : ''}`);
    return lines.join('\n');
  };

  V.downloadReceipt = (tx) => {
    V.downloadFile(`valore-receipt-TX-${String(tx.id).padStart(6, '0')}.txt`, V.buildReceipt(tx), 'text/plain;charset=utf-8');
  };

  V.exportTransactionsCsv = (txs) => {
    const rows = txs.map((tx) => [
      'TX-' + String(tx.id).padStart(6, '0'), new Date(tx.createdAt).toISOString(), TYPE_LABEL[tx.type] || tx.type,
      tx.direction === 'credit' ? 'Credit' : 'Debit', tx.description || '', (Number(tx.amountKobo || 0) / 100).toFixed(2),
      V.statusText(tx.status), tx.token || '',
    ]);
    V.csvDownload(`valore-history-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Reference', 'Date (UTC)', 'Type', 'Direction', 'Description', 'Amount (NGN)', 'Status', 'Token'], rows);
  };

  V.findTx = (id) => {
    const txs = (state.overview && state.overview.transactions) || [];
    return txs.find((t) => String(t.id) === String(id));
  };

  /* ------------------------------------------------------------------ */
  /* "Buy again" — prefill the shop form from a past transaction         */
  /* ------------------------------------------------------------------ */
  V.buyAgain = (tx) => {
    const d = tx.details || {};
    const S = state.shop;
    state.lastResult = null;
    if (tx.type === 'airtime') {
      state.shopTab = 'airtime';
      S.net = d.network || S.net;
      S.phone = d.phone || '';
      S.amount = d.amountNaira != null ? String(d.amountNaira) : '';
    } else if (tx.type === 'data') {
      state.shopTab = 'data';
      S.dataNet = d.network || S.dataNet;
      S.dataPhone = d.phone || '';
      S.planId = d.planId || '';
    } else if (tx.type === 'electricity') {
      state.shopTab = 'electricity';
      S.disco = d.disco || '';
      S.elecState = d.state || '';
      S.meter = d.meterNumber || '';
      S.elecAmt = d.valueKobo != null ? String(Math.round(Number(d.valueKobo) / 100)) : '';
    } else if (tx.type === 'cable') {
      state.shopTab = 'cable';
      S.cableProv = d.provider || '';
      S.pkgId = d.packageId || '';
      S.smartcard = d.smartcardNumber || '';
    }
    S.pin = '';
    state.view = 'shop';
    V.stopPoll();
    V.render();
    window.scrollTo({ top: 0, behavior: 'auto' });
    V.toast('Details filled in — review and confirm to buy again.');
  };

  /* ------------------------------------------------------------------ */
  /* sign out                                                            */
  /* ------------------------------------------------------------------ */
  V.signOut = async () => {
    try { await V.api('POST', '/api/logout', {}); } catch (e) { /* ignore */ }
    V.stopPoll();
    state.me = { role: null };
    state.overview = null;
    state.messages = null;
    state.lastResult = null;
    state.fundingResult = null;
    state.supportDraft = '';
    state.historySearch = '';
    state.historyType = '';
    V.toast('You have signed out.');
    V.nav('home');
  };

  /* ------------------------------------------------------------------ */
  /* delegated events                                                    */
  /* ------------------------------------------------------------------ */
  document.addEventListener('click', async (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;

    const navBtn = t.closest('[data-nav]');
    if (navBtn && !navBtn.disabled) {
      e.preventDefault();
      V.nav(navBtn.dataset.nav, { tab: navBtn.dataset.tab || '' });
      return;
    }

    const authBtn = t.closest('[data-auth]');
    if (authBtn) {
      e.preventDefault();
      state.authMode = authBtn.dataset.auth;
      state.authMsg = '';
      state.returnView = authBtn.dataset.return || state.returnView;
      V.nav('auth');
      return;
    }

    const copyBtn = t.closest('[data-copy]');
    if (copyBtn) {
      e.preventDefault();
      const ok = await V.copyText(copyBtn.dataset.copy);
      V.toast(ok ? 'Copied to clipboard.' : 'Could not copy — please select and copy manually.', ok ? 'ok' : 'err');
      return;
    }

    const act = t.closest('[data-action]');
    if (!act) return;
    const action = act.dataset.action;
    if (action === 'theme') { V.toggleTheme(); return; }
    if (action === 'signout') { e.preventDefault(); await V.signOut(); return; }
    if (action === 'dismiss-announce') {
      try { sessionStorage.setItem('valore-announce-dismissed', String(state.boot.settings.announcement || '')); } catch (err) { /* ignore */ }
      V.updateChrome();
      return;
    }
    if (action === 'receipt') {
      const tx = V.findTx(act.dataset.id);
      if (tx) V.downloadReceipt(tx);
      return;
    }
    if (action === 'again') {
      const tx = V.findTx(act.dataset.id);
      if (tx) V.buyAgain(tx);
      return;
    }
  });

  /* ------------------------------------------------------------------ */
  /* boot                                                                */
  /* ------------------------------------------------------------------ */
  V.boot = async () => {
    V.applyTheme();
    try {
      const boot = await V.api('GET', '/api/bootstrap');
      state.boot = boot;
      state.me = boot.me || { role: null };
      // default select values from catalogue
      const S = state.shop;
      if (!S.net && boot.catalog.networks.length) S.net = boot.catalog.networks[0];
      if (!S.dataNet && boot.catalog.networks.length) S.dataNet = boot.catalog.networks[0];
      if (!S.disco && boot.catalog.discos.length) S.disco = boot.catalog.discos[0];
      if (!S.cableProv && boot.catalog.cableProviders.length) S.cableProv = boot.catalog.cableProviders[0];
      if (V.isCustomer()) await V.loadOverview();
      V.render();
    } catch (e) {
      const el = $('#view');
      if (el) {
        el.innerHTML = `<div class="card" style="max-width:560px;margin:30px auto"><h2>Could not load Valore</h2><p class="muted mt-1">${esc(e.message)}</p><div class="mt-3"><button class="btn" type="button" id="retry-boot">Try again</button></div></div>`;
        const btn = $('#retry-boot');
        if (btn) btn.addEventListener('click', () => V.boot());
      }
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (document.body && document.body.dataset.app === 'admin') return; // admin console boots from admin-core.js
    V.applyTheme();
    V.boot();
  });
})(window.V);
