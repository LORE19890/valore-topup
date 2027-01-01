'use strict';
(() => {
  /* ================================================================== */
  /* helpers                                                             */
  /* ================================================================== */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]);
  const naira = (n) => '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');
  const usd = (n) => '$' + (Number(n) || 0).toLocaleString('en-US');
  const TYPE_LABEL = { data: 'Data', airtime: 'Airtime', electricity: 'Electricity', cable: 'Cable TV', funding: 'Wallet funding', refund: 'Refund', giftcard: 'Gift card sale' };
  const STATUS_LABEL = { pending: 'Pending', delivered: 'Delivered', failed: 'Failed', completed: 'Completed', confirmed: 'Confirmed', paid: 'Paid', rejected: 'Rejected' };
  const PURCHASE_TYPES = ['data', 'airtime', 'electricity', 'cable'];

  function badge(status) {
    const s = String(status || '').toLowerCase();
    const cls = s === 'delivered' || s === 'completed' || s === 'confirmed' || s === 'paid' ? 'ok'
      : s === 'pending' ? 'warn'
      : s === 'failed' || s === 'rejected' ? 'danger' : '';
    return `<span class="badge ${cls}">${esc(STATUS_LABEL[s] || s || 'Unknown')}</span>`;
  }
  function fmtDate(ts) {
    if (!ts) return '—';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function fmtShortDate(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
  }
  function digits(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function normalizePhoneInput(v) {
    let d = digits(v);
    if (d.length === 13 && d.startsWith('234')) d = '0' + d.slice(3);
    if (d.length === 14 && d.startsWith('0234')) d = '0' + d.slice(4);
    return d;
  }
  function validPhone(v) { return /^0[789][01]\d{8}$/.test(normalizePhoneInput(v)); }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()); }
  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((p) => p[0]).join('') || 'V').toUpperCase();
  }
  function safeStore(key, val) {
    try { if (val === undefined) return window.localStorage.getItem(key); window.localStorage.setItem(key, val); } catch (e) { return memoryStore[key] || null; }
    return null;
  }
  const memoryStore = {};
  let deviceIdCache = '';
  function getDeviceId() {
    if (deviceIdCache) return deviceIdCache;
    let id = safeStore('valore_device');
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id || '')) {
      const rnd = (window.crypto && crypto.getRandomValues) ? Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('') : Math.random().toString(36).slice(2) + Date.now().toString(36);
      id = 'dev-' + rnd;
      safeStore('valore_device', id);
    }
    deviceIdCache = id;
    return id;
  }
  function getTheme() {
    let t = safeStore('valore_theme');
    if (t !== 'dark' && t !== 'light') {
      t = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }
    return t;
  }
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    safeStore('valore_theme', t);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#04261A' : '#0A5C37');
  }
  applyTheme(getTheme());

  /* ================================================================== */
  /* inline icons and brand marks                                        */
  /* ================================================================== */
  const ICONS = {
    data: '<path d="M2.5 9a16 16 0 0 1 19 0"/><path d="M5.5 12.6a11 11 0 0 1 13 0"/><path d="M8.7 16.1a6 6 0 0 1 6.6 0"/><circle cx="12" cy="19.5" r="1.2" fill="currentColor" stroke="none"/>',
    airtime: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 18.3h3"/><path d="M4 8.5c.8-.7 1.7-.7 2.5 0M17.5 8.5c.8-.7 1.7-.7 2.5 0M2 5.5c1.5-1.3 3.8-1.3 5.3 0M16.7 5.5c1.5-1.3 3.8-1.3 5.3 0"/>',
    electricity: '<path d="M13.5 2 4.8 13.1c-.4.5 0 1.2.6 1.2h5.2l-1 7.2 8.7-11.1c.4-.5 0-1.2-.6-1.2h-5.2z"/>',
    cable: '<rect x="2.5" y="6.5" width="19" height="13" rx="2.5"/><path d="M8 2.5 12 6.5l4-4"/><path d="M7 19.5V22M17 19.5V22"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13"/><path d="M12 8C10.4 4.3 6.3 4.4 7.5 7.6 8 9 10 8.6 12 8zm0 0c1.6-3.7 5.7-3.6 4.5-.4C16 9 14 8.6 12 8z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 6.5"/>',
    shield: '<path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-4-.9L3 21l1.7-4.5A8.2 8.2 0 0 1 3 11.5a8.4 8.4 0 0 1 9-8.4 8.4 8.4 0 0 1 9 8.4z"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15h-.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    mail: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    upload: '<path d="M12 16V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 16v2.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V16"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 8h16"/><path d="M15 12.5h5v4h-5a2 2 0 0 1 0-4z"/>',
    bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M6.5 15h4"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bolt: '<path d="M13.5 2 4.8 13.1c-.4.5 0 1.2.6 1.2h5.2l-1 7.2 8.7-11.1c.4-.5 0-1.2-.6-1.2h-5.2z"/>',
    history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5V9H8"/><path d="M12 7.5V12l3 2"/>',
  };
  function ico(name, size) {
    const s = size || 20;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }
  const WA_ICON = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>';

  function netLogoSvg(network) {
    if (network === 'MTN') return '<svg viewBox="0 0 66 32" role="img" aria-label="MTN logo"><rect x="1" y="3" width="64" height="26" rx="13" fill="#FFCB05"/><text x="33" y="21.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="13.5" fill="#111111">MTN</text></svg>';
    if (network === 'Glo') return '<svg viewBox="0 0 62 32" role="img" aria-label="Glo logo"><rect x="1" y="3" width="60" height="26" rx="13" fill="#00A651"/><circle cx="14.5" cy="16" r="3" fill="#FFD400"/><text x="38" y="21.3" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="13.5" fill="#ffffff">glo</text></svg>';
    if (network === 'Airtel') return '<svg viewBox="0 0 72 32" role="img" aria-label="Airtel logo"><rect x="1" y="3" width="70" height="26" rx="13" fill="#ffffff" stroke="#E40000" stroke-width="2"/><path d="M10 21c2.6-7.6 7-11.5 13.5-11.5" fill="none" stroke="#E40000" stroke-width="3" stroke-linecap="round"/><text x="43" y="20.7" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="12.5" fill="#E40000">airtel</text></svg>';
    return '<svg viewBox="0 0 80 32" role="img" aria-label="9mobile logo"><rect x="1" y="3" width="78" height="26" rx="13" fill="#006B3F"/><text x="40" y="21.1" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="12.5" fill="#ffffff">9mobile</text></svg>';
  }
  const netLogo = (network) => `<span class="net-logo">${netLogoSvg(network)}</span>`;

  const GIFT_META = {
    'Apple / iTunes': {
      cls: 'gc-apple', short: 'Apple / iTunes',
      glyph: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.6 12.7c0-2 1.6-3 1.7-3.1-1-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7-.6 0-1.6-.7-2.6-.7-1.3 0-2.6.8-3.3 2-1.4 2.4-.4 6 1 8 .7 1 1.5 2.1 2.6 2 1 0 1.4-.7 2.7-.7 1.2 0 1.6.7 2.7.7 1.1 0 1.8-1 2.5-2 .8-1.2 1.1-2.3 1.1-2.4 0 0-2.5-.9-2.5-3.6zM14.7 6.3c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.5-1.2z"/></svg>',
    },
    Steam: {
      cls: 'gc-steam', short: 'Steam',
      glyph: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><circle cx="15.3" cy="8.8" r="2.3" fill="currentColor"/><path d="M9.8 14.4 13.8 10.5M4.2 14.8l5.4 1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="7.1" cy="15.9" r="2.2" fill="currentColor"/></svg>',
    },
    'Razer Gold': {
      cls: 'gc-razer', short: 'Razer Gold',
      glyph: '<span class="gc-letter">R</span>',
    },
    Amazon: {
      cls: 'gc-amazon', short: 'Amazon',
      glyph: '<svg viewBox="0 0 24 24" aria-hidden="true"><text x="11.6" y="14.6" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="900" font-size="15" fill="currentColor">a</text><path d="M4.8 17.2c3.7 2.6 9.6 2.6 13-.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="m16.4 15.8 2.2.6-.5-2.2" fill="currentColor"/></svg>',
    },
    'Google Play': {
      cls: 'gc-gplay', short: 'Google Play',
      glyph: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.5v17l9-8.5z" fill="#00C3FF"/><path d="M5 3.5 16.5 9.8 14 12z" fill="#00E676"/><path d="M5 20.5 16.5 14.2 14 12z" fill="#FF3A44"/><path d="m16.5 9.8 3 1.7c.8.4.8 1.6 0 2l-3 1.7L14 12z" fill="#FFC400"/></svg>',
    },
  };
  function giftLogo(brand) {
    const m = GIFT_META[brand] || { cls: '', glyph: '', short: brand };
    return `<span class="gc-logo ${m.cls}"><span class="gc-glyph">${m.glyph}</span><b>${esc(m.short)}</b></span>`;
  }
  function giftGlyphBox(brand) {
    const m = GIFT_META[brand] || { cls: '', glyph: '' };
    return `<span class="gc-badge ${m.cls}" aria-hidden="true">${m.glyph}</span>`;
  }

  /* ================================================================== */
  /* app state, API and toasts                                           */
  /* ================================================================== */
  const S = {
    boot: null, me: { role: null }, account: null,
    view: 'home', shopKind: 'data',
    shop: {
      data: { network: 'MTN', planId: null, phone: '' },
      airtime: { network: 'MTN', amount: 500, phone: '' },
      electricity: { disco: 'Ikeja Electric', amount: 1000, meterNumber: '' },
      cable: { provider: 'DSTV', packageId: 'dstv-padi', smartcardNumber: '' },
      gift: { brand: 'Apple / iTunes', country: 'USA', faceValue: '50', quantity: '1', method: 'code', cardCode: '', image: '', imageName: '' },
    },
    wallet: { funding: { provider: null, amount: '' }, withdraw: { amount: '' }, lastFunding: null },
    walletData: null, historyFilter: 'all', auth: null, pendingOrder: null,
    preset: null,
  };

  async function api(path, opts) {
    const o = opts || {};
    const headers = Object.assign({}, o.headers || {});
    let body;
    if (o.body !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(o.body); }
    let res;
    try {
      res = await fetch(path, { method: o.method || 'GET', headers, body, credentials: 'same-origin', cache: 'no-store' });
    } catch (e) {
      const err = new Error('Could not reach the server. Please check your connection and try again.');
      err.network = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Something went wrong. Please try again.');
      err.status = res.status; err.data = data || {};
      throw err;
    }
    return data || {};
  }

  function toast(msg, kind, ms) {
    const wrap = document.getElementById('toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.textContent = String(msg || '');
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.removeChild(wrap.firstElementChild);
    window.setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, ms || 4200);
  }
  function setBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
      btn.disabled = true;
      if (busyText) btn.textContent = busyText;
    } else {
      btn.disabled = false;
      if (btn.dataset.origHtml) { btn.innerHTML = btn.dataset.origHtml; delete btn.dataset.origHtml; }
    }
  }
  function formError(form, msg) {
    const box = form ? form.querySelector('.form-error') : null;
    if (!box) { if (msg) toast(msg, 'err'); return; }
    if (msg) { box.textContent = msg; box.classList.remove('hidden'); } else { box.textContent = ''; box.classList.add('hidden'); }
  }
  const isCustomer = () => S.me && S.me.role === 'customer';
  const isOwner = () => S.me && S.me.role === 'owner';
  const customerPrompt = (what) => { openAuth('signup', what); };

  function setMe(me) {
    S.me = me && typeof me === 'object' ? me : { role: null };
    S.account = isCustomer() ? S.me.account : null;
    if (!isCustomer()) { S.walletData = null; S.account = null; }
  }

  function sessionLost() {
    setMe({ role: null });
    S.walletData = null;
    renderHeader();
    render();
    toast('Your session ended. Please log in again.', 'info', 5000);
  }

  async function refreshCustomer(silent) {
    if (!isCustomer()) return;
    try {
      const d = await api('/api/me/wallet');
      S.walletData = d;
      if (d.account) { S.account = d.account; S.me.account = d.account; }
      renderHeader();
      if (!silent) render();
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        if (!silent) sessionLost();
      }
    }
  }

  /* ================================================================== */
  /* header, footer, FAB                                                 */
  /* ================================================================== */
  function renderHeader() {
    const area = document.getElementById('auth-area');
    if (!area) return;
    if (isCustomer()) {
      const c = S.account || S.me.account || { name: 'Customer', balanceNaira: 0 };
      area.innerHTML = `<button type="button" class="wallet-chip" data-nav="wallet" title="Open your wallet" aria-label="Wallet balance ${naira(c.balanceNaira)}. Open wallet."><span class="avatar">${esc(initials(c.name))}</span><span class="wc-text"><span class="wc-label">Wallet</span><span class="wc-bal">${naira(c.balanceNaira)}</span></span></button><button type="button" class="icon-btn" data-action="logout" aria-label="Log out" title="Log out">${ico('logout', 18)}</button>`;
    } else if (isOwner()) {
      area.innerHTML = '<a class="wallet-chip owner-chip" href="/admin" title="Open the owner console"><span class="avatar">S</span><span class="wc-text"><span class="wc-label">Owner</span><span class="wc-bal">Admin console</span></span></a><button type="button" class="icon-btn" data-action="logout" aria-label="Log out" title="Log out">' + ico('logout', 18) + '</button>';
    } else {
      area.innerHTML = '<button type="button" class="btn btn-sun" data-action="open-auth" data-mode="signup">Sign up</button><button type="button" class="btn btn-login" data-action="open-auth" data-mode="login">Log in</button>';
    }
  }

  function supportEmail() { return (S.boot && S.boot.settings && S.boot.settings.supportEmail) || 'valoretopup@gmail.com'; }
  function supportPhone() { return (S.boot && S.boot.settings && S.boot.settings.supportPhone) || ''; }
  function waLink() {
    const p = supportPhone();
    if (!p) return '';
    return 'https://wa.me/' + p + '?text=' + encodeURIComponent('Hello Valore Top Up, I need help with my account.');
  }
  function renderChrome() {
    const emailLink = document.getElementById('support-email');
    if (emailLink) { emailLink.textContent = supportEmail(); emailLink.href = 'mailto:' + supportEmail(); }
    const fab = document.getElementById('whatsapp-fab');
    if (fab) {
      if (supportPhone()) {
        fab.href = waLink();
        fab.target = '_blank';
        fab.rel = 'noopener noreferrer';
        fab.title = 'Chat on WhatsApp';
        fab.dataset.action = 'whatsapp-open';
      } else {
        fab.href = '#support';
        fab.removeAttribute('target');
        fab.removeAttribute('rel');
        fab.title = 'WhatsApp support';
        fab.dataset.action = 'whatsapp-page';
      }
    }
  }

  /* ================================================================== */
  /* routing                                                             */
  /* ================================================================== */
  const SHOP_KINDS = ['data', 'airtime', 'electricity', 'cable', 'giftcards'];
  function parseRoute() {
    const raw = String(window.location.hash || '').replace(/^#\/?/, '');
    if (!raw) return { view: 'home', kind: 'data' };
    const parts = raw.split('/');
    const view = ['home', 'shop', 'wallet', 'history', 'support'].includes(parts[0]) ? parts[0] : 'home';
    const kind = view === 'shop' && SHOP_KINDS.includes(parts[1]) ? parts[1] : 'data';
    return { view, kind };
  }
  function navigate(view, kind, preset) {
    if (preset) S.preset = preset;
    let hash = '#' + view;
    if (view === 'shop') hash += '/' + (kind || S.shopKind || 'data');
    if (window.location.hash === hash) { handleRoute(); }
    else window.location.hash = hash;
  }

  function prepareShopState(kind, preset) {
    const boot = S.boot;
    const p = preset || S.preset;
    S.preset = null;
    if (kind === 'data') {
      const d = S.shop.data;
      if (p && p.network && boot.dataPlans.some((x) => x.network === p.network)) { d.network = p.network; d.planId = null; }
      const plans = boot.dataPlans.filter((x) => x.network === d.network);
      if (!plans.some((x) => x.id === d.planId)) d.planId = plans[0] ? plans[0].id : null;
    }
    if (kind === 'airtime' && p && p.network && boot.products.some((x) => x.id === 'airtime-100')) {
      if (['MTN', 'Glo', 'Airtel', '9mobile'].includes(p.network)) S.shop.airtime.network = p.network;
    }
    if (kind === 'giftcards' && p && p.brand && boot.giftBrands.includes(p.brand)) {
      S.shop.gift.brand = p.brand;
    }
    if (kind === 'cable' && p && p.provider) {
      const pkg = boot.cablePackages.find((x) => x.provider === p.provider);
      if (pkg) { S.shop.cable.provider = p.provider; S.shop.cable.packageId = pkg.id; }
    }
    if (kind === 'electricity' && p && p.disco && boot.discos.includes(p.disco)) S.shop.electricity.disco = p.disco;
  }

  function handleRoute() {
    const r = parseRoute();
    S.view = r.view;
    if (r.view === 'shop') {
      S.shopKind = r.kind;
      prepareShopState(r.kind);
    }
    closeModal(true);
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (isCustomer() && (r.view === 'home' || r.view === 'wallet' || r.view === 'history')) {
      if (bootJustLoaded) bootJustLoaded = false;
      else refreshCustomer(false);
    }
  }

  function render() {
    renderHeader();
    renderChrome();
    const view = document.getElementById('view');
    if (!view || !S.boot) return;
    let html = '';
    if (S.view === 'home') html = renderHome();
    else if (S.view === 'shop') html = renderShop();
    else if (S.view === 'wallet') html = renderWallet();
    else if (S.view === 'history') html = renderHistory();
    else if (S.view === 'support') html = renderSupport();
    else html = renderHome();
    view.innerHTML = html;
    $$('#bottom-nav .nav-btn').forEach((b) => {
      const active = b.dataset.nav === S.view;
      if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  /* ================================================================== */
  /* shared lookups                                                      */
  /* ================================================================== */
  const NETWORKS = ['MTN', 'Glo', 'Airtel', '9mobile'];
  const CABLE_PROVIDERS = ['DSTV', 'GOtv', 'Startimes'];
  const GIFT_HINTS = {
    'Apple / iTunes': '16 characters, starts with X',
    Steam: '15 characters',
    'Razer Gold': '14 characters',
    Amazon: '14 characters',
    'Google Play': '16 characters',
  };
  const NET_COLORS = { MTN: '#F2B90F', Glo: '#00A651', Airtel: '#E40000', '9mobile': '#006B3F' };
  const dataPlanOf = (id) => (S.boot.dataPlans || []).find((p) => p.id === id) || null;
  const cablePkgOf = (id) => (S.boot.cablePackages || []).find((p) => p.id === id) || null;
  function productPrice(id, fallback) {
    const p = (S.boot.products || []).find((x) => x.id === id);
    return p ? p.priceNaira : fallback;
  }
  function latestPurchaseTx() {
    if (!S.walletData || !Array.isArray(S.walletData.transactions)) return null;
    return S.walletData.transactions.find((t) => PURCHASE_TYPES.includes(t.type)) || null;
  }
  function visitorPrompt(iconName, title, text, what) {
    return `<div class="panel pad empty">
      <span class="empty-ico">${ico(iconName, 26)}</span>
      <h2 style="font-size:1.4rem">${esc(title)}</h2>
      <p>${esc(text)}</p>
      <div class="row wrap" style="justify-content:center;margin-top:8px">
        <button type="button" class="btn" data-action="open-auth" data-mode="signup" data-prompt="${esc(what)}">Sign up</button>
        <button type="button" class="btn btn-ghost" data-action="open-auth" data-mode="login">Log in</button>
      </div>
    </div>`;
  }

  /* ================================================================== */
  /* HOME                                                                */
  /* ================================================================== */
  function renderHome() {
    const boot = S.boot;
    const isReturning = isCustomer();
    const first = isReturning && S.account && S.account.name ? S.account.name.split(/\s+/)[0] : '';
    const lastTx = isReturning ? latestPurchaseTx() : null;
    const giftBrands = boot.giftBrands || [];
    const tiles = [
      { kind: 'data', label: 'Data', sub: 'All 4 networks · 30 days', cls: 'tile-data', icon: 'data' },
      { kind: 'airtime', label: 'Airtime', sub: 'MTN · Glo · Airtel · 9mobile', cls: 'tile-airtime', icon: 'airtime' },
      { kind: 'electricity', label: 'Electricity', sub: '11 disco prepaid tokens', cls: 'tile-electricity', icon: 'electricity' },
      { kind: 'cable', label: 'Cable TV', sub: 'DSTV · GOtv · Startimes', cls: 'tile-cable', icon: 'cable' },
      { kind: 'giftcards', label: 'Gift Cards', sub: 'Sell cards for naira', cls: 'tile-gift', icon: 'gift' },
    ];
    const netCards = NETWORKS.map((network) => {
      const plans = boot.dataPlans.filter((p) => p.network === network).slice().sort((a, b) => a.priceNaira - b.priceNaira);
      if (!plans.length) return '';
      const cheapest = plans[0];
      const sample = boot.dataPlans.filter((p) => p.network === network).slice(0, 4);
      return `<article class="net-card" style="--net:${NET_COLORS[network] || '#0D7C53'}">
        <div class="net-head">${netLogo(network)}${network === 'MTN' ? '<span class="badge sun">Hot</span>' : ''}</div>
        <div class="net-price"><span>from</span><b>${naira(cheapest.priceNaira)}</b></div>
        <div class="net-meta">${esc(cheapest.size)} · 30 days</div>
        <ul class="net-plans">
          ${sample.map((p) => `<li><span>${esc(p.size)}</span><b>${naira(p.priceNaira)}</b></li>`).join('')}
        </ul>
        <button type="button" class="btn btn-soft btn-sm btn-block" data-nav="shop" data-kind="data" data-network="${esc(network)}">View ${esc(network)} plans</button>
      </article>`;
    }).join('');

    const giftTiles = giftBrands.map((brand) => {
      const rates = Object.values((boot.giftRates && boot.giftRates[brand]) || {}).map(Number).filter((n) => Number.isFinite(n) && n > 0);
      const top = rates.length ? Math.max.apply(null, rates) : null;
      return `<button type="button" class="gift-tile" data-nav="shop" data-kind="giftcards" data-brand="${esc(brand)}">
        ${giftLogo(brand)}<b>${esc(brand)}</b><small>${top ? 'Up to ' + naira(top) + ' per $1' : 'Check today’s rate'}</small>
      </button>`;
    }).join('');

    const buyAgain = lastTx ? `<section class="section">
      <div class="buy-again panel pad">
        <div class="ba-info">
          <span class="ba-ico">${ico(lastTx.type, 22)}</span>
          <div><b>Buy again</b><span>${esc(lastTx.description)}</span></div>
        </div>
        <button type="button" class="btn" data-action="rebuy" data-id="${lastTx.id}">Buy again</button>
      </div>
    </section>` : '';

    return `
    <section class="hero">
      <div class="hero-copy">
        <span class="hero-eyebrow">${isReturning && first ? 'Welcome back, ' + esc(first) : 'Nigeria’s everyday top-up shop'}</span>
        <h1>Data, airtime, bills &amp; gift cards — <em>sorted in seconds.</em></h1>
        <p class="lead">Top up any Nigerian network, pay your prepaid electricity or cable TV, and turn unused gift cards into naira — all from one clean wallet.</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-sun btn-lg" data-nav="shop" data-kind="data">Buy data ${ico('arrow', 17)}</button>
          <button type="button" class="btn btn-on-green btn-lg" data-nav="shop" data-kind="giftcards">Sell a gift card</button>
        </div>
        <div class="hero-points">
          <span>${ico('check', 15)} Prices shown before sign up</span>
          <span>${ico('check', 15)} Failed orders refunded automatically</span>
          <span>${ico('check', 15)} Wallet credited only on provider confirmation</span>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <div class="hero-card">
          <div class="hc-top"><span class="hc-dot"></span> MTN DATA</div>
          <div class="hc-size">1GB</div>
          <div class="hc-price">${naira((dataPlanOf('mtn-1') || { priceNaira: 350 }).priceNaira)}</div>
          <div class="hc-meta"><span>30 days</span><span>Instant</span></div>
        </div>
        ${isReturning && S.account ? `<div class="hero-float wallet-float"><b>₦</b> Wallet ${naira(S.account.balanceNaira)}</div>` : '<div class="hero-float"><b>₦</b> Pay from wallet</div>'}
      </div>
    </section>

    <section class="section" aria-labelledby="services-title">
      <div class="sec-head">
        <div><span class="kicker">Shop by service</span><h2 id="services-title">What do you need today?</h2></div>
      </div>
      <div class="tile-grid">
        ${tiles.map((t) => `<button type="button" class="tile ${t.cls}" data-nav="shop" data-kind="${t.kind}">
          <span class="tile-ico">${ico(t.icon, 23)}</span>
          <span class="tile-arrow">→</span>
          <span class="tile-txt"><b>${esc(t.label)}</b><small>${esc(t.sub)}</small></span>
        </button>`).join('')}
      </div>
      <div class="trust-row">
        <div class="trust-item"><span class="trust-ico">${ico('bolt', 19)}</span><div><b>Instant delivery</b><span>Top-ups are sent straight to the network.</span></div></div>
        <div class="trust-item"><span class="trust-ico">${ico('shield', 19)}</span><div><b>Failed payment? Automatic refund</b><span>If an order fails at VTpass, the money returns to your wallet.</span></div></div>
        <div class="trust-item"><span class="trust-ico">${ico('chat', 19)}</span><div><b>WhatsApp support</b><span>Reach a real person from the Support tab.</span></div></div>
      </div>
    </section>

    ${buyAgain}

    <section class="section" aria-labelledby="data-prices-title">
      <div class="sec-head">
        <div><span class="kicker">Live prices</span><h2 id="data-prices-title">Today’s data prices</h2><p class="sub">All 35 plans last 30 days. Prices are in naira and shown before you sign up.</p></div>
        <button type="button" class="btn btn-ghost btn-sm" data-nav="shop" data-kind="data">All data plans</button>
      </div>
      <div class="net-grid">${netCards}</div>
    </section>

    <section class="section" aria-labelledby="gift-title">
      <div class="panel pad gift-panel">
        <div class="sec-head">
          <div><span class="kicker">Gift cards</span><h2 id="gift-title">Turn unused gift cards into naira</h2><p class="sub">Pick a brand, country and amount to see the exact payout before you submit. ${isReturning ? 'The payout goes into your wallet once confirmed.' : 'Sign up to sell your card.'}</p></div>
          <button type="button" class="btn btn-sm" data-nav="shop" data-kind="giftcards">Sell a card</button>
        </div>
        <div class="gift-strip">${giftTiles}</div>
      </div>
    </section>

    <section class="section" aria-labelledby="how-title">
      <div class="sec-head"><div><span class="kicker">Simple by design</span><h2 id="how-title">How Valore works</h2></div></div>
      <div class="steps">
        <div class="step"><b><i>1</i> Create your wallet</b><p>Sign up with your name, phone number, password and a 4-digit transaction PIN. New devices are checked with a one-time code.</p></div>
        <div class="step"><b><i>2</i> Fund and buy</b><p>Your wallet is credited only when the payment provider confirms your money. Failed top-up orders are refunded automatically.</p></div>
        <div class="step"><b><i>3</i> Sell gift cards or relax</b><p>Get instant naira rates for five major gift-card brands. Your payout is credited after the card is confirmed.</p></div>
      </div>
    </section>`;
  }

  /* ================================================================== */
  /* SHOP                                                                */
  /* ================================================================== */
  const SHOP_META = {
    data: { tab: 'Data', icon: 'data', kicker: 'Data bundles', title: 'Cheap data, delivered fast', sub: 'Pick a network and a 30-day plan. The price you see is the price you pay from your wallet.' },
    airtime: { tab: 'Airtime', icon: 'airtime', kicker: 'Airtime top-up', title: 'Recharge any line in seconds', sub: 'Choose a network and a preset amount. Airtime is sent straight to the phone number you enter.' },
    electricity: { tab: 'Electricity', icon: 'electricity', kicker: 'Prepaid electricity', title: 'Buy a prepaid meter token', sub: 'Pick your disco, enter your meter number and the token amount. Your token appears as soon as it is delivered.' },
    cable: { tab: 'Cable TV', icon: 'cable', kicker: 'Cable TV', title: 'Renew your TV subscription', sub: 'DSTV, GOtv and Startimes packages for one month. Enter the smartcard or IUC number carefully.' },
    giftcards: { tab: 'Gift Cards', icon: 'gift', kicker: 'Sell gift cards', title: 'See your exact payout first', sub: 'Choose the brand, country and card amount. Code sales and photo sales are checked before the payout is credited.' },
  };

  function renderShop() {
    const kind = S.shopKind;
    const meta = SHOP_META[kind] || SHOP_META.data;
    const tabs = SHOP_KINDS.map((k) => {
      const m = SHOP_META[k];
      return `<button type="button" class="shop-tab" data-nav="shop" data-kind="${k}" ${k === kind ? 'aria-current="page"' : ''}>${ico(m.icon, 16)}<span>${esc(m.tab)}</span></button>`;
    }).join('');
    return `<div class="page-head">
      <span class="kicker">${esc(meta.kicker)}</span>
      <h1>${esc(meta.title)}</h1>
      <p>${esc(meta.sub)}</p>
    </div>
    <div class="shop-tabs" role="navigation" aria-label="Shop services">${tabs}</div>
    <div class="shop-layout">
      <form class="panel pad shop-form" id="shop-form" data-kind="${kind}" novalidate>
        <div id="shop-error" class="alert-box danger hidden" role="alert"></div>
        ${shopFormHTML(kind)}
      </form>
      <aside class="panel pad shop-side" id="shop-side">${shopSummaryHTML(kind)}</aside>
    </div>`;
  }

  function shopFormHTML(kind) {
    if (kind === 'data') {
      const d = S.shop.data;
      const plans = S.boot.dataPlans.filter((p) => p.network === d.network);
      return `<div class="form-block">
          <div class="form-block-title"><h3>1. Choose a network</h3></div>
          <div class="seg-grid">
            ${NETWORKS.map((n) => `<button type="button" class="seg ${d.network === n ? 'active' : ''}" data-action="shop-network" data-value="${esc(n)}" aria-pressed="${d.network === n}">${netLogo(n)}</button>`).join('')}
          </div>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>2. Pick a 30-day plan</h3><span>${plans.length} plan${plans.length === 1 ? '' : 's'}</span></div>
          <div class="plan-grid">
            ${plans.map((p) => `<button type="button" class="plan-btn ${d.planId === p.id ? 'active' : ''}" data-action="shop-plan" data-value="${esc(p.id)}" aria-pressed="${d.planId === p.id}">
              <span class="plan-size">${esc(p.size)}</span><span class="plan-price">${naira(p.priceNaira)}</span><span class="plan-valid">30 days</span>
            </button>`).join('')}
          </div>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>3. Phone number</h3></div>
          <div class="field">
            <label for="data-phone">Phone number to receive the data</label>
            <input class="input" id="data-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="08012345678" value="${esc(d.phone)}" data-shop-field="phone" maxlength="20" required>
            <span class="hint">Enter the Nigerian number that should receive the bundle.</span>
          </div>
        </div>`;
    }
    if (kind === 'airtime') {
      const a = S.shop.airtime;
      return `<div class="form-block">
          <div class="form-block-title"><h3>1. Choose a network</h3></div>
          <div class="seg-grid">
            ${NETWORKS.map((n) => `<button type="button" class="seg ${a.network === n ? 'active' : ''}" data-action="shop-network" data-value="${esc(n)}" aria-pressed="${a.network === n}">${netLogo(n)}</button>`).join('')}
          </div>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>2. Pick an amount</h3></div>
          <div class="chip-row">
            ${S.boot.airtimeAmounts.map((amt) => `<button type="button" class="chip ${Number(a.amount) === amt ? 'active' : ''}" data-action="shop-airtime-amount" data-value="${amt}" aria-pressed="${Number(a.amount) === amt}">${naira(productPrice('airtime-' + amt, amt))}</button>`).join('')}
          </div>
          <span class="hint">Face value delivered: ${naira(Number(a.amount) || 0)}. Price shown is what your wallet is charged.</span>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>3. Phone number</h3></div>
          <div class="field">
            <label for="airtime-phone">Phone number to top up</label>
            <input class="input" id="airtime-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="08012345678" value="${esc(a.phone)}" data-shop-field="phone" maxlength="20" required>
          </div>
        </div>`;
    }
    if (kind === 'electricity') {
      const e = S.shop.electricity;
      return `<div class="form-block">
          <div class="form-block-title"><h3>1. Electricity company</h3></div>
          <div class="field">
            <label for="elec-disco">Disco</label>
            <select class="input" id="elec-disco" name="disco" data-shop-field="disco">
              ${S.boot.discos.map((d) => `<option value="${esc(d)}" ${e.disco === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>2. Meter number</h3></div>
          <div class="field">
            <label for="elec-meter">Prepaid meter number</label>
            <input class="input mono" id="elec-meter" name="meterNumber" inputmode="numeric" autocomplete="off" placeholder="e.g. 1111111111111" value="${esc(e.meterNumber)}" data-shop-field="meterNumber" maxlength="20" required>
            <span class="hint">Digits only, 6 to 15 numbers. Check it carefully — tokens go to the meter you enter.</span>
          </div>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>3. Token amount</h3></div>
          <div class="chip-row">
            ${S.boot.electricityAmounts.map((amt) => `<button type="button" class="chip ${Number(e.amount) === amt ? 'active' : ''}" data-action="shop-elec-amount" data-value="${amt}" aria-pressed="${Number(e.amount) === amt}">${naira(productPrice('elec-' + amt, amt))}</button>`).join('')}
          </div>
          <span class="hint">Face value token: ${naira(Number(e.amount) || 0)}.</span>
        </div>`;
    }
    if (kind === 'cable') {
      const c = S.shop.cable;
      const pkgs = S.boot.cablePackages.filter((p) => p.provider === c.provider);
      return `<div class="form-block">
          <div class="form-block-title"><h3>1. Provider</h3></div>
          <div class="seg-grid cols-3">
            ${CABLE_PROVIDERS.map((p) => `<button type="button" class="seg ${c.provider === p ? 'active' : ''}" data-action="shop-cable-provider" data-value="${esc(p)}" aria-pressed="${c.provider === p}">${esc(p)}</button>`).join('')}
          </div>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>2. Package (1 month)</h3></div>
          <div class="pkg-grid">
            ${pkgs.map((p) => `<button type="button" class="plan-btn ${c.packageId === p.id ? 'active' : ''}" data-action="shop-cable-package" data-value="${esc(p.id)}" aria-pressed="${c.packageId === p.id}">
              <span class="plan-size">${esc(p.name)}</span><span class="plan-price">${naira(p.priceNaira)}</span><span class="plan-valid">1 month</span>
            </button>`).join('')}
          </div>
        </div>
        <div class="form-block">
          <div class="form-block-title"><h3>3. Smartcard / IUC number</h3></div>
          <div class="field">
            <label for="cable-smartcard">Smartcard or IUC number</label>
            <input class="input mono" id="cable-smartcard" name="smartcardNumber" inputmode="numeric" autocomplete="off" placeholder="e.g. 1212121212" value="${esc(c.smartcardNumber)}" data-shop-field="smartcardNumber" maxlength="20" required>
            <span class="hint">Digits only, 6 to 15 numbers, exactly as printed on your card or decoder.</span>
          </div>
        </div>`;
    }
    const g = S.shop.gift;
    const countries = S.boot.giftCountries || [];
    const rules = S.boot.giftCodeRules || {};
    const brandRule = rules[g.brand] || {};
    const ruleHint = GIFT_HINTS[g.brand] || 'Enter the card code';
    const codeHint = brandRule.prefix ? `${brandRule.len} characters, starting with “${brandRule.prefix}”.` : `${brandRule.len || ''} characters. Check the code on the back of your card.`;
    return `<div class="form-block">
        <div class="form-block-title"><h3>1. Gift card brand</h3></div>
        <div class="seg-grid cols-3">
          ${S.boot.giftBrands.map((b) => `<button type="button" class="seg col ${g.brand === b ? 'active' : ''}" data-action="shop-gift-brand" data-value="${esc(b)}" aria-pressed="${g.brand === b}">${giftLogo(b)}<small>${esc(GIFT_HINTS[b] || '')}</small></button>`).join('')}
        </div>
      </div>
      <div class="form-block">
        <div class="form-block-title"><h3>2. Card country</h3><span>Rate shown in the summary</span></div>
        <div class="chip-row">
          ${countries.map((c) => `<button type="button" class="chip ${g.country === c ? 'active' : ''}" data-action="shop-gift-country" data-value="${esc(c)}" aria-pressed="${g.country === c}">${esc(c)}</button>`).join('')}
        </div>
      </div>
      <div class="form-block">
        <div class="form-block-title"><h3>3. Card amount &amp; quantity</h3></div>
        <div class="form-grid">
          <div class="field">
            <label for="gift-face">Card value in US dollars</label>
            <div class="input-wrap"><span class="prefix">$</span><input class="input has-prefix" id="gift-face" name="faceValue" type="number" min="1" max="500" step="1" inputmode="numeric" value="${esc(g.faceValue)}" data-shop-field="faceValue" required></div>
            <div class="chip-row" style="margin-top:2px">
              ${[10, 25, 50, 100, 200].map((v) => `<button type="button" class="chip ${Number(g.faceValue) === v ? 'active' : ''}" style="min-height:34px;padding:5px 11px;font-size:0.78rem" data-action="shop-gift-face" data-value="${v}">$${v}</button>`).join('')}
            </div>
          </div>
          <div class="field">
            <label for="gift-qty">How many cards?</label>
            <input class="input" id="gift-qty" name="quantity" type="number" min="1" max="100" step="1" inputmode="numeric" value="${esc(g.quantity)}" data-shop-field="quantity" required>
            <div class="chip-row" style="margin-top:2px">
              ${[1, 2, 5, 10].map((v) => `<button type="button" class="chip ${Number(g.quantity) === v ? 'active' : ''}" style="min-height:34px;padding:5px 11px;font-size:0.78rem" data-action="shop-gift-qty" data-value="${v}">${v}</button>`).join('')}
            </div>
          </div>
        </div>
        <span class="hint">Whole dollar amounts from $1 to $500 per card, up to 100 cards.</span>
      </div>
      <div class="form-block">
        <div class="form-block-title"><h3>4. How will you send the card?</h3></div>
        <div class="seg-grid cols-2">
          <button type="button" class="seg ${g.method === 'code' ? 'active' : ''}" data-action="shop-gift-method" data-value="code" aria-pressed="${g.method === 'code'}">${ico('card', 17)} Card code</button>
          <button type="button" class="seg ${g.method === 'photo' ? 'active' : ''}" data-action="shop-gift-method" data-value="photo" aria-pressed="${g.method === 'photo'}">${ico('upload', 17)} Card photo</button>
        </div>
        ${g.method === 'code' ? `<div class="field">
            <label for="gift-code">Card code (${esc(g.brand)})</label>
            <input class="input mono" id="gift-code" name="cardCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="${Number(brandRule.len) || 32}" placeholder="${esc(ruleHint)}" value="${esc(g.cardCode)}" data-shop-field="cardCode">
            <span class="hint">${esc(codeHint)} Spaces are ignored. A code can only be sold once.</span>
          </div>` : (g.image ? `<div class="upload-preview">
              <img src="${esc(g.image)}" alt="Gift card photo preview">
              <div class="grow"><b>${esc(g.imageName || 'Card photo')}</b><span>Photo ready to submit</span></div>
              <button type="button" class="btn btn-soft btn-sm" data-action="remove-gift-image">Remove</button>
            </div>` : `<div class="upload-zone">
              <input type="file" id="gift-photo-input" accept="image/png,image/jpeg,image/webp" data-gift-photo>
              <label class="upload-box" for="gift-photo-input">
                ${ico('upload', 26)}
                <b>Tap to upload a photo of the card</b>
                <small>PNG, JPG or WebP · up to 1.5 MB</small>
              </label>
            </div>`)}
        ${g.method === 'photo' ? '<span class="hint">Photo sales wait for the owner to confirm the card and credit your wallet.</span>' : '<span class="hint">Code sales stay pending until the trade is confirmed. You are paid only after the card is verified.</span>'}
      </div>`;
  }

  function giftCalc() {
    const g = S.shop.gift;
    const rates = (S.boot.giftRates && S.boot.giftRates[g.brand]) || {};
    const rate = Number(rates[g.country]);
    const face = Number(g.faceValue);
    const qty = Number(g.quantity);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    if (!Number.isInteger(face) || face < 1 || face > 500) return null;
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) return null;
    return { rate, face, qty, payout: rate * face * qty };
  }

  function line(label, value) {
    return `<div class="sline"><span>${esc(label)}</span><b>${value}</b></div>`;
  }

  function shopSummaryHTML(kind) {
    kind = kind || S.shopKind;
    const visitor = !isCustomer();
    const owner = isOwner();
    let head = '';
    let lines = '';
    let total = '';
    let note = '';
    let btnLabel = '';
    if (kind === 'data') {
      const d = S.shop.data; const plan = dataPlanOf(d.planId);
      head = `<div class="summary-head"><span class="sum-ico">${ico('data', 21)}</span><div><b>${esc(d.network)} data</b><span>${plan ? esc(plan.size) + ' · 30 days' : 'Choose a plan'}</span></div></div>`;
      lines = line('Network', esc(d.network)) + line('Bundle', plan ? esc(plan.size) + ' · 30 days' : '—') + line('Recipient', d.phone ? esc(d.phone) : '—');
      total = `<div class="summary-total"><span>Total to pay</span><b>${plan ? naira(plan.priceNaira) : '—'}</b></div>`;
      note = 'Data is sent to the number you enter. Failed VTpass orders are refunded to your wallet automatically.';
      btnLabel = visitor ? 'Sign up to pay' : owner ? 'Customer account needed' : 'Buy data now';
    } else if (kind === 'airtime') {
      const a = S.shop.airtime; const price = productPrice('airtime-' + Number(a.amount), Number(a.amount) || 0);
      head = `<div class="summary-head"><span class="sum-ico">${ico('airtime', 21)}</span><div><b>${esc(a.network)} airtime</b><span>${naira(a.amount)} face value</span></div></div>`;
      lines = line('Network', esc(a.network)) + line('Face value', naira(a.amount)) + line('Recipient', a.phone ? esc(a.phone) : '—');
      total = `<div class="summary-total"><span>Total to pay</span><b>${naira(price)}</b></div>`;
      note = 'Airtime is sent to any Nigerian number on the network you choose. Failed orders are refunded automatically.';
      btnLabel = visitor ? 'Sign up to pay' : owner ? 'Customer account needed' : 'Buy airtime now';
    } else if (kind === 'electricity') {
      const e = S.shop.electricity; const price = productPrice('elec-' + Number(e.amount), Number(e.amount) || 0);
      head = `<div class="summary-head"><span class="sum-ico">${ico('electricity', 21)}</span><div><b>Prepaid token</b><span>${naira(e.amount)} · ${esc(e.disco)}</span></div></div>`;
      lines = line('Disco', esc(e.disco)) + line('Meter number', e.meterNumber ? esc(e.meterNumber) : '—') + line('Token amount', naira(e.amount));
      total = `<div class="summary-total"><span>Total to pay</span><b>${naira(price)}</b></div>`;
      note = 'Your prepaid token appears on screen and in History as soon as it is delivered.';
      btnLabel = visitor ? 'Sign up to pay' : owner ? 'Customer account needed' : 'Buy token now';
    } else if (kind === 'cable') {
      const c = S.shop.cable; const pkg = cablePkgOf(c.packageId);
      head = `<div class="summary-head"><span class="sum-ico">${ico('cable', 21)}</span><div><b>${esc(c.provider)} ${pkg ? esc(pkg.name) : ''}</b><span>${pkg ? naira(pkg.priceNaira) + ' · 1 month' : 'Choose a package'}</span></div></div>`;
      lines = line('Provider', esc(c.provider)) + line('Package', pkg ? esc(pkg.name) + ' · 1 month' : '—') + line('Smartcard / IUC', c.smartcardNumber ? esc(c.smartcardNumber) : '—');
      total = `<div class="summary-total"><span>Total to pay</span><b>${pkg ? naira(pkg.priceNaira) : '—'}</b></div>`;
      note = '1 month subscription. Check the smartcard / IUC number carefully before paying.';
      btnLabel = visitor ? 'Sign up to pay' : owner ? 'Customer account needed' : 'Pay cable TV';
    } else {
      const g = S.shop.gift; const calc = giftCalc();
      const rate = calc ? calc.rate : Number(((S.boot.giftRates || {})[g.brand] || {})[g.country]);
      head = `<div class="summary-head"><span class="sum-ico">${ico('gift', 21)}</span><div><b>${esc(g.brand)}</b><span>${esc(g.country)} · sell gift card</span></div></div>`;
      lines = line('Brand', esc(g.brand))
        + line('Country', esc(g.country))
        + line('Your rate', Number.isFinite(rate) && rate > 0 ? naira(rate) + ' per $1' : '—')
        + line('Cards', `${Number.isFinite(Number(g.faceValue)) ? usd(g.faceValue) : '—'} × ${esc(g.quantity || '—')}`)
        + line('Delivery', g.method === 'code' ? 'Card code' : 'Card photo');
      total = `<div class="payout-box"><div class="pb-label">You will receive</div><div class="pb-amount">${calc ? naira(calc.payout) : '—'}</div><div class="pb-sub">${calc ? 'Exact payout before any fee — no surprises.' : 'Enter a whole dollar amount from $1 to $500 and a quantity from 1 to 100.'}</div></div>`;
      note = 'Every card is checked before payout. Code and photo sales stay pending until the trade is confirmed and the payout is credited to your wallet.';
      btnLabel = visitor ? 'Sign up to sell your card' : owner ? 'Customer account needed' : 'Submit gift card';
    }
    return `${head}<div class="summary-lines">${lines}</div>${total}<button type="submit" form="shop-form" class="btn btn-lg btn-block" id="shop-submit" style="margin-top:14px">${esc(btnLabel)}</button>
      ${visitor ? `<div class="auth-switch" style="margin-top:10px">Already have an account? <button type="button" data-action="open-auth" data-mode="login">Log in</button></div>` : ''}
      <p class="side-note" style="margin-top:12px">${esc(note)}</p>`;
  }

  function updateShopSummary() {
    const side = document.getElementById('shop-side');
    if (side) side.innerHTML = shopSummaryHTML(S.shopKind);
  }

  /* ================================================================== */
  /* WALLET                                                              */
  /* ================================================================== */
  function renderWallet() {
    const head = `<div class="page-head"><span class="kicker">Wallet</span><h1>Your money, ready to spend</h1><p>Add money, request a withdrawal and manage the 4-digit PIN used for purchases of ₦10,000 or more.</p></div>`;
    if (!isCustomer()) {
      return head + visitorPrompt('wallet', 'Sign up to pay', 'Your Valore wallet holds your balance for data, airtime, electricity and cable TV, and receives your gift-card payouts. Sign up or log in to fund it.', 'Sign up to pay');
    }
    const c = S.account || S.me.account || { name: '', phone: '', balanceNaira: 0, hasPin: false };
    const w = S.walletData || { funding: [], withdrawals: [] };
    const payments = (S.boot.settings && S.boot.settings.services && S.boot.settings.services.payments) || {};
    const avail = Object.keys(payments).filter((k) => payments[k]);
    const fw = S.wallet.funding;
    if (!fw.provider || !payments[fw.provider]) fw.provider = avail[0] || null;
    const fundingRows = (w.funding || []).slice(0, 6).map((f) => `<div class="simple-row">
        <div class="sr-main"><b class="mono">${esc(f.ref)}</b><span>${esc(f.method)} · ${fmtDate(f.createdAt)}${f.providerRef ? ' · provider ref ' + esc(f.providerRef) : ''}</span></div>
        <div class="row" style="gap:8px"><span class="sr-amt">${naira(f.amountNaira)}</span>${badge(f.status)}</div>
      </div>`).join('');
    const withdrawRows = (w.withdrawals || []).slice(0, 6).map((x) => `<div class="simple-row">
        <div class="sr-main"><b>Withdrawal #${x.id}</b><span>${fmtDate(x.createdAt)}${x.paidAt ? ' · paid ' + fmtDate(x.paidAt) : ''}</span></div>
        <div class="row" style="gap:8px"><span class="sr-amt">${naira(x.amountNaira)}</span>${badge(x.status)}</div>
      </div>`).join('');
    const last = S.wallet.lastFunding;
    const lastBox = last ? `<div class="alert-box ok" style="align-items:center"><div class="grow"><b>Payment request ${esc(last.ref)} is waiting for ${esc(last.method)}.</b><br><span class="small">${naira(last.amountNaira)} will be added to your wallet only after ${esc(last.method)} confirms it. There is no manual credit.</span></div></div>` : '';
    return `${head}
    <div class="wallet-grid">
      <section class="wallet-hero" aria-label="Wallet balance">
        <div class="wh-label">Wallet balance</div>
        <div class="wh-balance">${naira(c.balanceNaira)}</div>
        <div class="wh-user">${esc(c.name)} · ${esc(c.phone)}</div>
        <div class="wh-actions">
          <button type="button" class="btn btn-sun" data-action="scroll-wallet" data-target="funding">${ico('plus', 17)} Add money</button>
          <button type="button" class="btn btn-on-green" data-action="scroll-wallet" data-target="withdrawals">Withdraw</button>
        </div>
        <div class="wh-note">Wallet funded only by payment-provider confirmation. Failed orders are refunded automatically. Gift-card payouts land here after confirmation.</div>
      </section>

      <section class="panel pad" id="funding" aria-labelledby="funding-title">
        <div class="panel-title"><h3 id="funding-title">Add money to wallet</h3><span class="badge ${avail.length ? 'ok' : 'warn'}">${avail.length ? avail.length + ' provider' + (avail.length > 1 ? 's' : '') + ' live' : 'No provider connected'}</span></div>
        <form id="fund-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          ${lastBox}
          <div class="field">
            <label for="fund-amount">Amount to add (₦)</label>
            <div class="input-wrap"><span class="prefix">₦</span><input class="input has-prefix" id="fund-amount" name="amountNaira" type="number" min="50" max="1000000" step="1" inputmode="numeric" placeholder="5000" value="${esc(fw.amount)}"></div>
            <div class="chip-row" style="margin-top:2px">
              ${[1000, 2000, 5000, 10000, 20000].map((v) => `<button type="button" class="chip" data-action="fund-amount" data-value="${v}">${naira(v)}</button>`).join('')}
            </div>
          </div>
          <div>
            <span class="label" style="display:block;margin-bottom:6px">Payment provider</span>
            <div class="pay-providers">
              ${['Paystack', 'Flutterwave', 'Monnify'].map((m) => `<button type="button" class="pay-provider ${fw.provider === m ? 'active' : ''}" data-action="pay-provider" data-value="${m}" ${payments[m] ? '' : 'disabled'} aria-pressed="${fw.provider === m}"><b>${m}</b><small>${payments[m] ? 'Connected' : 'Not connected yet'}</small></button>`).join('')}
            </div>
          </div>
          ${avail.length ? '' : '<div class="alert-box warn"><span>Online funding is not connected yet. The owner needs to add payment-provider keys on the server. No wallet can be credited by hand or by screenshot.</span></div>'}
          <button type="submit" class="btn btn-block" ${avail.length ? '' : 'disabled'}>Create payment request</button>
          <p class="side-note">A request is created as pending. Your wallet is credited once, and only when the payment provider sends a signed confirmation. A payment can never credit twice.</p>
        </form>
        <hr class="divider">
        <h4 style="margin-bottom:8px">Recent funding requests</h4>
        <div class="simple-list">${fundingRows || '<p class="small muted">No wallet funding requests yet.</p>'}</div>
      </section>
    </div>

    <div class="wallet-grid mt-3">
      <section class="panel pad" id="withdrawals" aria-labelledby="withdraw-title">
        <div class="panel-title"><h3 id="withdraw-title">Withdraw to bank</h3></div>
        <form id="withdraw-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          <div class="field">
            <label for="withdraw-amount">Amount to withdraw (₦)</label>
            <div class="input-wrap"><span class="prefix">₦</span><input class="input has-prefix" id="withdraw-amount" name="amountNaira" type="number" min="1" step="1" inputmode="numeric" placeholder="1000" value="${esc(S.wallet.withdraw.amount)}"></div>
            <span class="hint">Available now: ${naira(c.balanceNaira)}. The owner reviews each request and marks it as paid.</span>
          </div>
          <button type="submit" class="btn btn-block btn-ghost">Request withdrawal</button>
          <p class="side-note">The amount is held from your wallet as soon as you request it. If the owner rejects the request, the money is returned to your wallet.</p>
        </form>
        <hr class="divider">
        <h4 style="margin-bottom:8px">Recent withdrawals</h4>
        <div class="simple-list">${withdrawRows || '<p class="small muted">No withdrawal requests yet.</p>'}</div>
      </section>

      <section class="panel pad" id="pin" aria-labelledby="pin-title">
        <div class="panel-title"><h3 id="pin-title">Transaction PIN</h3><span class="badge ${c.hasPin ? 'ok' : 'warn'}">${c.hasPin ? 'PIN set' : 'No PIN yet'}</span></div>
        <p class="small muted mb-2">Your 4-digit PIN is required for purchases of ₦10,000 or more. Smaller purchases do not ask for it. Never share your PIN with anyone.</p>
        <form id="pin-change-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          ${c.hasPin ? `<div class="field"><label for="pin-current">Current PIN</label><input class="input pin-dots" id="pin-current" name="currentPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••"></div>` : ''}
          <div class="form-grid">
            <div class="field"><label for="pin-new">New 4-digit PIN</label><input class="input pin-dots" id="pin-new" name="newPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••"></div>
            <div class="field"><label for="pin-confirm">Repeat new PIN</label><input class="input pin-dots" id="pin-confirm" name="confirmPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••"></div>
          </div>
          <button type="submit" class="btn btn-block btn-soft">${c.hasPin ? 'Change transaction PIN' : 'Set transaction PIN'}</button>
        </form>
      </section>
    </div>`;
  }

  /* ================================================================== */
  /* HISTORY                                                             */
  /* ================================================================== */
  const HISTORY_FILTERS = [
    ['all', 'All'], ['data', 'Data'], ['airtime', 'Airtime'], ['electricity', 'Electricity'], ['cable', 'Cable TV'], ['wallet', 'Wallet'], ['giftcards', 'Gift cards'],
  ];
  function txCardHTML(t) {
    const credit = t.direction === 'credit' || ['funding', 'refund', 'giftcard'].includes(t.type);
    const cls = t.type === 'refund' ? 'refund' : t.type === 'giftcard' ? 'giftcard' : credit ? 'credit' : '';
    const token = t.token || (t.details && t.details.vtpass && t.details.vtpass.token) || '';
    const msg = t.details && t.details.vtpass && t.details.vtpass.message ? t.details.vtpass.message : '';
    const extra = [
      badge(t.status),
      t.refunded ? '<span class="badge ok">Refunded</span>' : '',
      token ? `<span class="token-box">Token: ${esc(token)}<button type="button" class="btn btn-soft btn-sm" data-action="copy" data-copy="${esc(token)}">Copy</button></span>` : '',
      t.status === 'failed' && msg ? `<span class="small muted">${esc(msg)}</span>` : '',
    ].filter(Boolean).join('');
    const rebuy = PURCHASE_TYPES.includes(t.type) ? `<button type="button" class="btn btn-soft btn-sm" data-action="rebuy" data-id="${t.id}">Buy again</button>` : '';
    return `<article class="tx-card">
      <span class="tx-icon ${cls}">${ico(t.type === 'funding' ? 'wallet' : t.type === 'refund' ? 'shield' : t.type === 'giftcard' ? 'gift' : t.type, 20)}</span>
      <div class="tx-main">
        <div class="tx-top"><b>${esc(t.description || TYPE_LABEL[t.type] || 'Transaction')}</b></div>
        <div class="tx-meta">${esc(TYPE_LABEL[t.type] || t.type)} · #${t.id} · ${fmtDate(t.createdAt)}</div>
        <div class="tx-extra">${extra}</div>
      </div>
      <div class="tx-side">
        <span class="tx-price ${credit ? 'credit' : 'debit'}">${credit ? '+' : '−'}${naira(t.amountNaira)}</span>
        ${rebuy}
      </div>
    </article>`;
  }
  function giftRowHTML(g) {
    const isCode = g.kind === 'code';
    const sub = g.status === 'completed' ? 'Credited to wallet' : g.status === 'pending' ? 'Waiting for confirmation' : 'Not paid';
    return `<article class="gc-row">
      <span class="gc-ico">${giftGlyphBox(g.brand)}</span>
      <div><b>${esc(g.brand)} · ${esc(g.country)}</b><div class="gc-meta">${usd(g.faceValue)} × ${g.quantity} · ${isCode ? 'Card code' : 'Card photo'} · ${fmtDate(g.createdAt)}</div></div>
      <div class="gc-payout">${naira(g.payoutNaira)} ${badge(g.status)}<small>${sub}</small></div>
    </article>`;
  }
  function renderHistory() {
    const head = `<div class="page-head"><span class="kicker">History</span><h1>Your orders &amp; payouts</h1><p>Every top-up, refund, gift-card sale and wallet movement in one place. Failed paid orders show their automatic refund here.</p></div>`;
    if (!isCustomer()) {
      return head + visitorPrompt('history', 'Sign up to see your buys…', 'Once you sign up you can track every order status — pending, delivered or failed — and see your refunds and gift-card payouts.', 'Sign up to see your buys…');
    }
    const w = S.walletData || { transactions: [], giftCards: [] };
    const allTx = w.transactions || [];
    const allGc = w.giftCards || [];
    const filter = S.historyFilter || 'all';
    const filterRow = `<div class="filter-row" role="tablist" aria-label="Filter history">${HISTORY_FILTERS.map(([id, label]) => `<button type="button" class="filter-btn ${filter === id ? 'active' : ''}" data-action="hist-filter" data-value="${id}" role="tab" aria-selected="${filter === id}">${label}</button>`).join('')}</div>`;
    let txs = [];
    if (filter === 'all') txs = allTx;
    else if (filter === 'wallet') txs = allTx.filter((t) => ['funding', 'refund'].includes(t.type));
    else if (filter === 'giftcards') txs = [];
    else txs = allTx.filter((t) => t.type === filter);
    let body = '';
    if (filter === 'giftcards') {
      body = allGc.length ? `<div class="stack">${allGc.map(giftRowHTML).join('')}</div>` : `<div class="panel empty"><span class="empty-ico">${ico('gift', 24)}</span><b>No gift card sales yet</b><p>When you sell a card, its payout and status will appear here.</p></div>`;
    } else if (filter === 'all') {
      const txHtml = txs.length ? `<div class="tx-list">${txs.map(txCardHTML).join('')}</div>` : `<div class="panel empty"><span class="empty-ico">${ico('history', 24)}</span><b>Nothing here yet</b><p>Your purchases, funding and refunds will show up here after your first order.</p><div class="row wrap" style="justify-content:center;margin-top:6px"><button type="button" class="btn btn-sm" data-nav="shop" data-kind="data">Buy data</button><button type="button" class="btn btn-soft btn-sm" data-nav="shop" data-kind="giftcards">Sell a gift card</button></div></div>`;
      const gcHtml = allGc.length ? `<section class="section"><div class="sec-head"><div><span class="kicker">Gift card sales</span><h2>Your sold cards</h2></div></div><div class="stack">${allGc.map(giftRowHTML).join('')}</div></section>` : '';
      body = txHtml + gcHtml;
    } else {
      body = txs.length ? `<div class="tx-list">${txs.map(txCardHTML).join('')}</div>` : `<div class="panel empty"><span class="empty-ico">${ico('history', 24)}</span><b>No ${esc((HISTORY_FILTERS.find((x) => x[0] === filter) || ['', ''])[1].toLowerCase())} records yet</b><p>Try another filter or come back after your next order.</p></div>`;
    }
    return head + filterRow + body;
  }

  /* ================================================================== */
  /* SUPPORT                                                             */
  /* ================================================================== */
  function renderSupport() {
    const email = supportEmail();
    const phone = supportPhone();
    const wa = waLink();
    return `<div class="page-head"><span class="kicker">Support</span><h1>We’re here to help</h1><p>Questions about an order, a refund or a gift-card sale? Reach the Valore Top Up team.</p></div>
    <div class="support-grid">
      <div class="panel pad support-card">
        <span class="sc-ico">${ico('mail', 23)}</span>
        <h3>Email support</h3>
        <p>Send us your phone number, order details and what happened. We reply to every message.</p>
        <a class="btn" href="mailto:${esc(email)}">${esc(email)}</a>
      </div>
      <div class="panel pad support-card">
        <span class="sc-ico wa">${ico('chat', 23)}</span>
        <h3>WhatsApp</h3>
        ${phone ? `<p>Chat directly with the owner on the official Valore Top Up WhatsApp number.</p><a class="btn btn-ok" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>` : '<p>The floating WhatsApp button opens this Support page until the owner adds the company WhatsApp number.</p><div class="alert-box warn"><span>No WhatsApp number has been added yet. Please use the support email above for now.</span></div>'}
      </div>
    </div>
    <section class="section">
      <div class="sec-head"><div><span class="kicker">Quick answers</span><h2>Frequently asked questions</h2></div></div>
      <div class="panel faq">
        <details open><summary>How do I add money to my wallet?</summary><p>Open the Wallet tab, enter an amount, choose a connected payment provider and create a payment request. Your wallet is credited only after the payment provider confirms the payment. Nobody can credit a wallet by hand or from a screenshot, and one payment can never credit twice.</p></details>
        <details><summary>My order says pending. What happens next?</summary><p>Pending means VTpass has not yet given a final answer, or the order is waiting for confirmation. We keep checking it — most pending orders either deliver or fail shortly. If an order finally fails, the amount you paid is refunded to your wallet automatically. You can track every status in History.</p></details>
        <details><summary>Why was I asked for a transaction PIN?</summary><p>Purchases of ₦10,000 or more need your 4-digit transaction PIN. You choose it when you sign up and can change it in the Wallet tab. Smaller purchases do not ask for a PIN.</p></details>
        <details><summary>How do gift-card payouts work?</summary><p>Choose the brand, country, card value and quantity to see your exact naira payout before submitting. All five brands — Apple / iTunes, Steam, Razer Gold, Amazon and Google Play — are accepted for the listed countries. A card code can only be sold once. Code and photo sales stay pending until the card is verified, then the payout is credited to your wallet.</p></details>
        <details><summary>Why did my login ask for a one-time code?</summary><p>When you log in on a new device, we ask for a 6-digit code before entering your account. This protects your wallet if your password is ever seen by someone else.</p></details>
        <details><summary>I requested a withdrawal. When will I be paid?</summary><p>The owner reviews withdrawal requests and marks them as paid. The amount is held from your wallet when you request it; if the request is rejected, it is returned to your wallet.</p></details>
      </div>
    </section>`;
  }

  /* ================================================================== */
  /* MODALS                                                              */
  /* ================================================================== */
  function openModal(html) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = html;
    document.body.style.overflow = 'hidden';
    const target = root.querySelector('[autofocus]') || root.querySelector('input:not([type=hidden]):not([type=file]), select, textarea');
    if (target) window.setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 40);
  }
  function closeModal() {
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
    document.body.style.overflow = '';
    S.pendingOrder = null;
    S.auth = null;
  }

  /* ------------------------------ Auth modal ------------------------- */
  function openAuth(mode, prompt) {
    const m = mode === 'login' ? 'login' : 'signup';
    S.auth = { mode: m, prompt: prompt || '', stage: 'form', phone: '', otpFallback: '', smsSent: false, otpMessage: '' };
    renderAuthModal();
  }
  function renderAuthModal() {
    const a = S.auth;
    if (!a) return;
    const promptBox = a.prompt ? `<div class="auth-prompt">${ico('bolt', 17)}<span>${esc(a.prompt)}</span></div>` : '';
    if (a.stage === 'otp') {
      const body = `<div class="modal-head">
          <div><h3 id="auth-title">Verify this device</h3><p>A quick one-time code keeps your wallet safe.</p></div>
          <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
        </div>
        <div class="modal-body">
          ${a.otpFallback ? `<div class="alert-box warn"><div><b>SMS delivery is not connected yet.</b><br>Use this one-time code to finish logging in on this device:<div class="otp-fallback" style="margin-top:7px">${esc(a.otpFallback)}</div></div></div>` : `<div class="alert-box ok"><span>We sent a 6-digit code to the phone number ending in ${esc(String(a.phone || '').slice(-4))}. It expires in 10 minutes.</span></div>`}
          <form id="otp-form" class="stack" novalidate>
            <div class="form-error alert-box danger hidden" role="alert"></div>
            <div class="field">
              <label for="otp-code">6-digit verification code</label>
              <input class="input otp-input" id="otp-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" autofocus>
              <span class="hint">Logging in from a new device needs this code. Entering it remembers this device.</span>
            </div>
            <button type="submit" class="btn btn-lg btn-block">Verify &amp; log in</button>
          </form>
          <div class="auth-switch"><button type="button" data-action="auth-back">Use a different account</button></div>
        </div>`;
      openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">${body}</div></div>`);
      return;
    }
    const tabs = `<div class="auth-tabs" role="tablist" aria-label="Account">
      <button type="button" class="${a.mode === 'signup' ? 'active' : ''}" data-action="auth-tab" data-mode="signup" role="tab" aria-selected="${a.mode === 'signup'}">Sign up</button>
      <button type="button" class="${a.mode === 'login' ? 'active' : ''}" data-action="auth-tab" data-mode="login" role="tab" aria-selected="${a.mode === 'login'}">Log in</button>
    </div>`;
    const signup = `<form id="auth-form" data-mode="signup" class="stack" novalidate>
        <div class="form-error alert-box danger hidden" role="alert"></div>
        <div class="field"><label for="auth-name">Full name</label><input class="input" id="auth-name" name="name" autocomplete="name" placeholder="e.g. Ada Obi" maxlength="80" autofocus></div>
        <div class="field"><label for="auth-phone">Phone number</label><input class="input" id="auth-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="08012345678" maxlength="20"></div>
        <div class="field"><label for="auth-password">Password</label><input class="input" id="auth-password" name="password" type="password" autocomplete="new-password" placeholder="At least 6 characters" minlength="6"></div>
        <div class="field"><label for="auth-pin">4-digit transaction PIN</label><input class="input pin-dots" id="auth-pin" name="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••"><span class="hint">Choose any 4 digits. You will enter it for purchases of ₦10,000 or more.</span></div>
        <button type="submit" class="btn btn-lg btn-block">Create account</button>
      </form>
      <div class="auth-switch">Already have an account? <button type="button" data-action="auth-tab" data-mode="login">Log in</button></div>`;
    const login = `<form id="auth-form" data-mode="login" class="stack" novalidate>
        <div class="form-error alert-box danger hidden" role="alert"></div>
        <div class="field"><label for="auth-phone">Phone number</label><input class="input" id="auth-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="08012345678" maxlength="20" autofocus></div>
        <div class="field"><label for="auth-password">Password</label><input class="input" id="auth-password" name="password" type="password" autocomplete="current-password" placeholder="Your password"></div>
        <button type="submit" class="btn btn-lg btn-block">Log in</button>
      </form>
      <div class="auth-switch">I am new - <button type="button" data-action="auth-tab" data-mode="signup">create an account</button></div>`;
    const body = `<div class="modal-head">
        <div><h3 id="auth-title">${a.mode === 'signup' ? 'Create your account' : 'Welcome back'}</h3><p>${a.mode === 'signup' ? 'It takes less than a minute to open your Valore wallet.' : 'Log in with the phone number and password you signed up with.'}</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">${promptBox}${tabs}${a.mode === 'signup' ? signup : login}</div>`;
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">${body}</div></div>`);
  }
  async function finishLogin(me, msg) {
    closeModal();
    setMe(me);
    await refreshCustomer(true);
    render();
    toast(msg || 'You are logged in.', 'ok');
  }

  /* ------------------------------ Purchase modals -------------------- */
  function openConfirmModal(order) {
    S.pendingOrder = order;
    const c = S.account || S.me.account || { balanceNaira: 0 };
    const after = (Number(c.balanceNaira) || 0) - order.total;
    const pinNeeded = order.total >= 10000;
    const rows = order.rows.map(([k, v]) => `<div class="rb-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    const body = `<div class="modal-head">
        <div><h3 id="confirm-title">Confirm your order</h3><p>Check the details before paying from your wallet.</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <div class="receipt-box">
          ${rows}
          <div class="rb-row" style="border-top:1px dashed var(--line);padding-top:8px"><span>Total to pay</span><b>${naira(order.total)}</b></div>
          <div class="rb-row"><span>Wallet balance now</span><b>${naira(c.balanceNaira)}</b></div>
          <div class="rb-row"><span>Wallet balance after</span><b>${naira(after)}</b></div>
        </div>
        ${pinNeeded ? `<div class="alert-box"><span>${ico('lock', 16)} Purchases of ₦10,000 or more need your 4-digit transaction PIN. Tap continue to enter it.</span></div>` : ''}
        <div id="confirm-error" class="alert-box danger hidden" role="alert"></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button>
          <button type="button" class="btn" data-action="confirm-order">${pinNeeded ? 'Continue to PIN' : 'Pay ' + naira(order.total)}</button>
        </div>
      </div>`;
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title">${body}</div></div>`);
  }

  function openPinModal(order) {
    S.pendingOrder = order;
    const body = `<div class="modal-head">
        <div><h3 id="pin-title">Enter your transaction PIN</h3><p>This purchase is ${naira(order.total)}, so we need your 4-digit PIN.</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <div class="receipt-box">
          ${order.rows.map(([k, v]) => `<div class="rb-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}
          <div class="rb-row" style="border-top:1px dashed var(--line);padding-top:8px"><span>Total to pay</span><b>${naira(order.total)}</b></div>
        </div>
        <form id="pin-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          <div class="field">
            <label for="pay-pin">4-digit transaction PIN</label>
            <input class="input otp-input" id="pay-pin" name="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" autofocus>
            <span class="hint">Forgot your PIN? Close this and change it in the Wallet tab after logging in.</span>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn">Pay ${naira(order.total)}</button>
          </div>
        </form>
      </div>`;
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="pin-title">${body}</div></div>`);
  }

  async function runPurchase(order, pin) {
    const body = Object.assign({}, order.payload);
    if (pin !== undefined) body.pin = pin;
    try {
      const data = await api(order.endpoint, { method: 'POST', body });
      if (data.account) { S.account = data.account; S.me.account = data.account; }
      await refreshCustomer(true);
      render();
      showResultModal(order, data);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, err };
    }
  }

  function showResultModal(order, data) {
    S.pendingOrder = null;
    const tx = data.transaction || {};
    const status = tx.status || 'pending';
    const token = tx.token || (tx.details && tx.details.vtpass && tx.details.vtpass.token) || '';
    const cls = status === 'delivered' ? 'ok' : status === 'failed' ? 'danger' : 'warn';
    const iconName = status === 'delivered' ? 'check' : status === 'failed' ? 'x' : 'clock';
    const title = status === 'delivered' ? (order.resultTitle || 'Order delivered') : status === 'failed' ? 'Order failed' : 'Order pending';
    const refundNote = status === 'failed' && tx.refunded ? `<div class="alert-box ok"><span>${ico('shield', 16)} ${esc(naira(tx.amountNaira))} was refunded to your wallet automatically. A failed order is never left out of pocket.</span></div>` : '';
    const pendingNote = status === 'pending' ? '<div class="alert-box"><span>This order is still open. You can check its status in History at any time. If it fails, the money is refunded automatically.</span></div>' : '';
    const rows = order.rows.map(([k, v]) => `<div class="rb-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    const body = `<div class="modal-head">
        <div><h3 id="result-title">${esc(title)}</h3><p>${esc(data.message || '')}</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <span class="modal-icon ${cls}">${ico(iconName, 26)}</span>
        ${refundNote}${pendingNote}
        ${token ? `<div class="payout-box"><div class="pb-label">Prepaid token</div><div class="pb-amount" style="font-family:var(--font-mono);font-size:1.05rem;letter-spacing:.03em;word-break:break-all">${esc(token)}</div><button type="button" class="btn btn-soft btn-sm" style="margin-top:8px" data-action="copy" data-copy="${esc(token)}">${ico('copy', 15)} Copy token</button></div>` : ''}
        <div class="receipt-box">
          <div class="rb-row"><span>Status</span><b>${badge(status)}</b></div>
          ${rows}
          <div class="rb-row" style="border-top:1px dashed var(--line);padding-top:8px"><span>Amount paid</span><b>${naira(tx.amountNaira != null ? tx.amountNaira : order.total)}</b></div>
          <div class="rb-row"><span>Order number</span><b>#${esc(tx.id || '—')}</b></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-nav="history">View history</button>
          <button type="button" class="btn" data-action="close-modal">Done</button>
        </div>
      </div>`;
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="result-title">${body}</div></div>`);
  }

  function showGiftResultModal(data) {
    const t = data.trade || {};
    const body = `<div class="modal-head">
        <div><h3 id="gift-result-title">Gift card submitted</h3><p>${esc(data.message || 'Your card is waiting for confirmation.')}</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <span class="modal-icon warn">${ico('clock', 26)}</span>
        <div class="alert-box"><span>The payout is credited to your wallet only after the card is verified and the trade is confirmed. You can follow the status in History.</span></div>
        <div class="receipt-box">
          <div class="rb-row"><span>Status</span><b>${badge(t.status || 'pending')}</b></div>
          <div class="rb-row"><span>Brand</span><b>${esc(t.brand || '')}</b></div>
          <div class="rb-row"><span>Country</span><b>${esc(t.country || '')}</b></div>
          <div class="rb-row"><span>Cards</span><b>${usd(t.faceValue || 0)} × ${esc(t.quantity || 1)}</b></div>
          <div class="rb-row"><span>Method</span><b>${t.kind === 'photo' ? 'Card photo' : 'Card code'}</b></div>
          <div class="rb-row" style="border-top:1px dashed var(--line);padding-top:8px"><span>Payout</span><b>${naira(t.payoutNaira || 0)}</b></div>
          <div class="rb-row"><span>Trade number</span><b>#${esc(t.id || '—')}</b></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-nav="history">View history</button>
          <button type="button" class="btn" data-action="close-modal">Done</button>
        </div>
      </div>`;
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="gift-result-title">${body}</div></div>`);
  }

  /* ================================================================== */
  /* shop validation / submit                                            */
  /* ================================================================== */
  function showShopError(msg) {
    const box = document.getElementById('shop-error');
    if (!box) { toast(msg, 'err', 5500); return; }
    box.textContent = msg;
    box.classList.remove('hidden');
    try { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* ignore */ }
  }
  function buildShopOrder(kind) {
    const boot = S.boot;
    if (kind === 'data') {
      const d = S.shop.data; const plan = dataPlanOf(d.planId);
      if (!plan || plan.network !== d.network) throw new Error('Choose a data plan first.');
      const phone = normalizePhoneInput(d.phone);
      if (!validPhone(phone)) throw new Error('Enter a valid Nigerian phone number (for example 08012345678).');
      return { kind, endpoint: '/api/purchase/data', payload: { network: d.network, planId: plan.id, phone }, total: plan.priceNaira, resultTitle: 'Data delivered', rows: [['Service', 'Data'], ['Network', d.network], ['Plan', plan.size + ' · 30 days'], ['Recipient', phone]] };
    }
    if (kind === 'airtime') {
      const a = S.shop.airtime; const amount = Number(a.amount);
      if (!boot.airtimeAmounts.includes(amount)) throw new Error('Choose an airtime amount from the list.');
      const phone = normalizePhoneInput(a.phone);
      if (!validPhone(phone)) throw new Error('Enter a valid Nigerian phone number (for example 08012345678).');
      const price = productPrice('airtime-' + amount, amount);
      return { kind, endpoint: '/api/purchase/airtime', payload: { network: a.network, amountNaira: amount, phone }, total: price, resultTitle: 'Airtime delivered', rows: [['Service', 'Airtime'], ['Network', a.network], ['Face value', naira(amount)], ['Recipient', phone]] };
    }
    if (kind === 'electricity') {
      const e = S.shop.electricity; const amount = Number(e.amount);
      if (!boot.discos.includes(e.disco)) throw new Error('Choose your electricity company.');
      if (!boot.electricityAmounts.includes(amount)) throw new Error('Choose a token amount from the list.');
      const meter = digits(e.meterNumber);
      if (!/^\d{6,15}$/.test(meter)) throw new Error('Enter a valid meter number (6 to 15 digits).');
      const price = productPrice('elec-' + amount, amount);
      return { kind, endpoint: '/api/purchase/electricity', payload: { disco: e.disco, amountNaira: amount, meterNumber: meter }, total: price, resultTitle: 'Electricity token delivered', rows: [['Service', 'Prepaid electricity'], ['Disco', e.disco], ['Meter number', meter], ['Token amount', naira(amount)]] };
    }
    if (kind === 'cable') {
      const c = S.shop.cable; const pkg = cablePkgOf(c.packageId);
      if (!CABLE_PROVIDERS.includes(c.provider) || !pkg || pkg.provider !== c.provider) throw new Error('Choose a cable TV package first.');
      const card = digits(c.smartcardNumber);
      if (!/^\d{6,15}$/.test(card)) throw new Error('Enter a valid smartcard / IUC number (6 to 15 digits).');
      return { kind, endpoint: '/api/purchase/cable', payload: { provider: c.provider, packageId: pkg.id, smartcardNumber: card }, total: pkg.priceNaira, resultTitle: 'Cable TV renewed', rows: [['Service', 'Cable TV'], ['Provider', c.provider], ['Package', pkg.name + ' · 1 month'], ['Smartcard / IUC', card]] };
    }
    const g = S.shop.gift;
    if (!boot.giftBrands.includes(g.brand)) throw new Error('Choose a gift card brand.');
    if (!boot.giftCountries.includes(g.country)) throw new Error('Choose the card country.');
    const face = Number(g.faceValue); const qty = Number(g.quantity);
    if (!Number.isInteger(face) || face < 1 || face > 500) throw new Error('Enter a whole dollar amount from $1 to $500.');
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) throw new Error('Quantity must be a whole number from 1 to 100.');
    const calc = giftCalc();
    if (!calc) throw new Error('This brand and country rate is not available right now.');
    const payload = { brand: g.brand, country: g.country, faceValue: face, quantity: qty };
    let methodLabel = 'Card code';
    if (g.method === 'code') {
      const code = String(g.cardCode || '').replace(/\s+/g, '').toUpperCase();
      if (!code) throw new Error('Enter the card code, or switch to Card photo.');
      const rules = (boot.giftCodeRules || {})[g.brand] || {};
      if (rules.len && code.length !== rules.len) throw new Error(`The card code for ${g.brand} must be ${rules.len} characters.`);
      if (rules.prefix && !code.startsWith(rules.prefix)) throw new Error(`${g.brand} card codes must start with “${rules.prefix}”.`);
      payload.cardCode = code;
    } else {
      if (!g.image) throw new Error('Upload a photo of the card, or switch to Card code.');
      payload.image = g.image;
      methodLabel = 'Card photo';
    }
    return { kind: 'giftcards', endpoint: '/api/giftcards', payload, total: 0, rows: [['Brand', g.brand], ['Country', g.country], ['Cards', usd(face) + ' × ' + qty], ['Delivery', methodLabel], ['Payout', naira(calc.payout)]] };
  }

  async function submitGift(order) {
    const btn = document.getElementById('shop-submit');
    setBusy(btn, true, 'Submitting…');
    try {
      const data = await api(order.endpoint, { method: 'POST', body: order.payload });
      S.shop.gift.cardCode = ''; S.shop.gift.image = ''; S.shop.gift.imageName = '';
      await refreshCustomer(true);
      render();
      showGiftResultModal(data);
      return;
    } catch (err) {
      if (err.status === 401) { sessionLost(); return; }
      setBusy(btn, false);
      showShopError(err.message);
    }
  }

  async function handleShopSubmit(form) {
    const kind = form.dataset.kind;
    if (!isCustomer()) {
      openAuth('signup', kind === 'giftcards' ? 'Sign up to sell your card' : 'Sign up to pay');
      return;
    }
    if (isOwner()) {
      toast('Use a customer account to shop. Log out of the owner session first.', 'info', 4500);
      return;
    }
    const errBox = document.getElementById('shop-error');
    if (errBox) { errBox.classList.add('hidden'); errBox.textContent = ''; }
    let order;
    try { order = buildShopOrder(kind); } catch (err) { showShopError(err.message); return; }
    if (kind === 'giftcards') { await submitGift(order); return; }
    openConfirmModal(order);
  }

  async function handleConfirmOrder(btn) {
    const order = S.pendingOrder;
    if (!order) return;
    if (order.total >= 10000) { openPinModal(order); return; }
    setBusy(btn, true, 'Paying…');
    const out = await runPurchase(order);
    if (out.ok) return;
    const err = out.err;
    if (err.status === 401) { closeModal(); sessionLost(); return; }
    setBusy(btn, false);
    const box = document.getElementById('confirm-error');
    if (box) { box.textContent = err.message; box.classList.remove('hidden'); }
    else toast(err.message, 'err', 5500);
  }

  async function handlePinSubmit(form) {
    const order = S.pendingOrder;
    if (!order) { closeModal(); return; }
    const pin = String(new FormData(form).get('pin') || '').trim();
    if (!/^\d{4}$/.test(pin)) { formError(form, 'Enter your 4-digit transaction PIN.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    formError(form, '');
    setBusy(btn, true, 'Paying…');
    const out = await runPurchase(order, pin);
    if (out.ok) return;
    const err = out.err;
    setBusy(btn, false);
    if (err.status === 401) { closeModal(); sessionLost(); return; }
    if (/pin/i.test(err.message)) {
      formError(form, err.message);
      const input = form.querySelector('input[name="pin"]');
      if (input) { input.value = ''; input.focus(); }
      return;
    }
    closeModal();
    toast(err.message, 'err', 6500);
  }

  /* ================================================================== */
  /* wallet / history actions                                            */
  /* ================================================================== */
  async function handleFundSubmit(form) {
    const amount = Number(S.wallet.funding.amount);
    const method = S.wallet.funding.provider;
    if (!method) { formError(form, 'Choose a connected payment provider first.'); return; }
    if (!Number.isInteger(amount) || amount < 50 || amount > 1000000) { formError(form, 'Enter a whole amount from ₦50 to ₦1,000,000.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    formError(form, '');
    setBusy(btn, true, 'Creating request…');
    try {
      const data = await api('/api/funding', { method: 'POST', body: { amountNaira: amount, method } });
      S.wallet.lastFunding = data.funding;
      S.wallet.funding.amount = '';
      await refreshCustomer(true);
      render();
      toast('Payment request created. It stays pending until the provider confirms it.', 'ok', 5500);
    } catch (err) {
      if (err.status === 401) { sessionLost(); return; }
      setBusy(btn, false);
      formError(form, err.message);
    }
  }
  async function handleWithdrawSubmit(form) {
    const amount = Number(S.wallet.withdraw.amount);
    const bal = Number((S.account && S.account.balanceNaira) || 0);
    if (!Number.isInteger(amount) || amount < 1) { formError(form, 'Enter a whole naira amount above zero.'); return; }
    if (amount > bal) { formError(form, `You only have ${naira(bal)} in your wallet.`); return; }
    const btn = form.querySelector('button[type="submit"]');
    formError(form, '');
    setBusy(btn, true, 'Sending request…');
    try {
      const data = await api('/api/withdrawals', { method: 'POST', body: { amountNaira: amount } });
      if (data.account) { S.account = data.account; S.me.account = data.account; }
      S.wallet.withdraw.amount = '';
      await refreshCustomer(true);
      render();
      toast(data.message || 'Withdrawal request submitted.', 'ok', 5000);
    } catch (err) {
      if (err.status === 401) { sessionLost(); return; }
      setBusy(btn, false);
      formError(form, err.message);
    }
  }
  async function handlePinChangeSubmit(form) {
    const fd = new FormData(form);
    const currentPin = String(fd.get('currentPin') || '').trim();
    const newPin = String(fd.get('newPin') || '').trim();
    const confirmPin = String(fd.get('confirmPin') || '').trim();
    if (!/^\d{4}$/.test(newPin)) { formError(form, 'Your new transaction PIN must be exactly 4 digits.'); return; }
    if (newPin !== confirmPin) { formError(form, 'The two new PINs do not match.'); return; }
    if ((S.account && S.account.hasPin) && !currentPin) { formError(form, 'Enter your current PIN.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    formError(form, '');
    setBusy(btn, true, 'Saving…');
    try {
      const data = await api('/api/me/pin', { method: 'POST', body: { currentPin, newPin, confirmPin } });
      if (data.account) { S.account = data.account; S.me.account = data.account; }
      await refreshCustomer(true);
      render();
      toast(data.message || 'Transaction PIN saved.', 'ok');
    } catch (err) {
      if (err.status === 401) { sessionLost(); return; }
      setBusy(btn, false);
      formError(form, err.message);
    }
  }

  function rebuy(id) {
    if (!isCustomer()) { openAuth('signup', 'Sign up to buy again'); return; }
    const tx = ((S.walletData && S.walletData.transactions) || []).find((t) => t.id === Number(id));
    if (!tx) { toast('That order could not be found.', 'err'); return; }
    const d = tx.details || {};
    if (tx.type === 'data') {
      if (!NETWORKS.includes(d.network)) { toast('This order cannot be repeated automatically.', 'err'); return; }
      S.shop.data.network = d.network;
      S.shop.data.planId = d.planId || null;
      S.shop.data.phone = d.phone || '';
      navigate('shop', 'data');
      return;
    }
    if (tx.type === 'airtime') {
      if (!NETWORKS.includes(d.network)) { toast('This order cannot be repeated automatically.', 'err'); return; }
      S.shop.airtime.network = d.network;
      S.shop.airtime.amount = Number(d.amountNaira) || 500;
      S.shop.airtime.phone = d.phone || '';
      navigate('shop', 'airtime');
      return;
    }
    if (tx.type === 'electricity') {
      if (!S.boot.discos.includes(d.disco)) { toast('This order cannot be repeated automatically.', 'err'); return; }
      S.shop.electricity.disco = d.disco;
      S.shop.electricity.amount = Number(d.amountNaira) || 1000;
      S.shop.electricity.meterNumber = d.meterNumber || '';
      navigate('shop', 'electricity');
      return;
    }
    if (tx.type === 'cable') {
      if (!CABLE_PROVIDERS.includes(d.provider)) { toast('This order cannot be repeated automatically.', 'err'); return; }
      S.shop.cable.provider = d.provider;
      S.shop.cable.packageId = d.packageId || null;
      S.shop.cable.smartcardNumber = d.smartcardNumber || '';
      navigate('shop', 'cable');
      return;
    }
    toast('This record cannot be bought again.', 'info');
  }

  async function copyText(text) {
    const value = String(text == null ? '' : text);
    if (!value) return;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(value); }
      else {
        const ta = document.createElement('textarea'); ta.value = value; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      }
      toast('Copied.', 'ok', 1800);
    } catch (e) { toast('Could not copy. Select the text and copy it manually.', 'err'); }
  }

  async function doLogout() {
    try { await api('/api/logout', { method: 'POST', body: {} }); } catch (e) { /* ignore */ }
    setMe({ role: null });
    S.walletData = null; S.wallet.lastFunding = null; S.historyFilter = 'all';
    closeModal();
    render();
    toast('You have been logged out.', 'info');
  }

  /* ================================================================== */
  /* gift photo input                                                    */
  /* ================================================================== */
  function handleGiftPhoto(file) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { toast('Use a PNG, JPG or WebP photo of the card.', 'err'); return; }
    if (file.size > 1.5 * 1024 * 1024) { toast('That photo is too large. Use an image under 1.5 MB.', 'err'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      S.shop.gift.image = String(reader.result || '');
      S.shop.gift.imageName = file.name || 'card-photo';
      if (S.view === 'shop' && S.shopKind === 'giftcards') render();
    };
    reader.onerror = () => toast('Could not read that photo. Please try another file.', 'err');
    reader.readAsDataURL(file);
  }

  /* ================================================================== */
  /* events                                                              */
  /* ================================================================== */
  document.addEventListener('click', (e) => {
    const backdrop = e.target.closest ? e.target.closest('[data-modal-backdrop]') : null;
    if (backdrop && e.target === backdrop) { closeModal(); return; }
    const nav = e.target.closest ? e.target.closest('[data-nav]') : null;
    if (nav) {
      e.preventDefault();
      const preset = {};
      if (nav.dataset.network) preset.network = nav.dataset.network;
      if (nav.dataset.brand) preset.brand = nav.dataset.brand;
      const view = nav.dataset.nav;
      navigate(view, nav.dataset.kind, Object.keys(preset).length ? preset : null);
      return;
    }
    const el = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    const action = el.dataset.action;
    const val = el.dataset.value;
    if (action === 'whatsapp-open') return;
    if (action === 'whatsapp-page') { e.preventDefault(); navigate('support'); return; }
    if (action === 'theme') {
      const next = getTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      el.setAttribute('aria-label', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      return;
    }
    if (action === 'open-auth') { e.preventDefault(); openAuth(el.dataset.mode || 'signup', el.dataset.prompt || ''); return; }
    if (action === 'auth-tab') { if (S.auth) { S.auth.mode = el.dataset.mode === 'login' ? 'login' : 'signup'; S.auth.stage = 'form'; renderAuthModal(); } return; }
    if (action === 'auth-back') { openAuth('login', S.auth ? S.auth.prompt : ''); return; }
    if (action === 'close-modal') { closeModal(); return; }
    if (action === 'logout') { doLogout(); return; }
    if (action === 'copy') { copyText(el.dataset.copy); return; }
    if (action === 'rebuy') { closeModal(); rebuy(el.dataset.id); return; }
    if (action === 'retry-boot') { init(); return; }
    if (action === 'hist-filter') { S.historyFilter = val || 'all'; render(); return; }
    if (action === 'fund-amount') { S.wallet.funding.amount = String(val || ''); render(); return; }
    if (action === 'pay-provider') { S.wallet.funding.provider = val || null; render(); return; }
    if (action === 'scroll-wallet') {
      const target = document.getElementById(el.dataset.target || 'funding');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const input = target.querySelector('input[type="number"]');
        if (input) window.setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }, 350);
      }
      return;
    }
    /* shop selections */
    if (action === 'shop-network') {
      const shop = S.shop[S.shopKind];
      shop.network = val;
      if (S.shopKind === 'data') {
        const first = S.boot.dataPlans.find((p) => p.network === val);
        shop.planId = first ? first.id : null;
      }
      render(); return;
    }
    if (action === 'shop-plan') { S.shop.data.planId = val; render(); return; }
    if (action === 'shop-airtime-amount') { S.shop.airtime.amount = Number(val); render(); return; }
    if (action === 'shop-elec-amount') { S.shop.electricity.amount = Number(val); render(); return; }
    if (action === 'shop-cable-provider') {
      S.shop.cable.provider = val;
      const first = S.boot.cablePackages.find((p) => p.provider === val);
      S.shop.cable.packageId = first ? first.id : null;
      render(); return;
    }
    if (action === 'shop-cable-package') { S.shop.cable.packageId = val; render(); return; }
    if (action === 'shop-gift-brand') { S.shop.gift.brand = val; S.shop.gift.cardCode = ''; render(); return; }
    if (action === 'shop-gift-country') { S.shop.gift.country = val; render(); return; }
    if (action === 'shop-gift-face') { S.shop.gift.faceValue = String(val); render(); return; }
    if (action === 'shop-gift-qty') { S.shop.gift.quantity = String(val); render(); return; }
    if (action === 'shop-gift-method') { S.shop.gift.method = val === 'photo' ? 'photo' : 'code'; render(); return; }
    if (action === 'remove-gift-image') { S.shop.gift.image = ''; S.shop.gift.imageName = ''; render(); return; }
    if (action === 'confirm-order') { handleConfirmOrder(el); return; }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.closest('#shop-form') && t.dataset.shopField) {
      const shop = S.shop[S.shopKind];
      if (shop) { shop[t.dataset.shopField] = t.value; updateShopSummary(); }
      return;
    }
    if (t.id === 'fund-amount') { S.wallet.funding.amount = t.value; return; }
    if (t.id === 'withdraw-amount') { S.wallet.withdraw.amount = t.value; return; }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('[data-gift-photo]')) { handleGiftPhoto(t.files && t.files[0]); return; }
    if (t.closest('#shop-form') && t.dataset.shopField) {
      const shop = S.shop[S.shopKind];
      if (shop) { shop[t.dataset.shopField] = t.value; updateShopSummary(); }
    }
  });

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (!f || f.tagName !== 'FORM') return;
    if (f.id === 'auth-form') {
      e.preventDefault();
      const mode = f.dataset.mode;
      const fd = new FormData(f);
      const btn = f.querySelector('button[type="submit"]');
      formError(f, '');
      if (mode === 'signup') {
        const name = String(fd.get('name') || '').trim();
        const phone = String(fd.get('phone') || '').trim();
        const password = String(fd.get('password') || '');
        const pin = String(fd.get('pin') || '').trim();
        if (name.length < 2) { formError(f, 'Enter your full name.'); return; }
        if (!validPhone(phone)) { formError(f, 'Enter a valid Nigerian phone number (for example 08012345678).'); return; }
        if (password.length < 6) { formError(f, 'Use a password of at least 6 characters.'); return; }
        if (!/^\d{4}$/.test(pin)) { formError(f, 'Your transaction PIN must be exactly 4 digits.'); return; }
        setBusy(btn, true, 'Creating account…');
        try {
          const data = await api('/api/register', { method: 'POST', body: { name, phone, password, pin, deviceId: getDeviceId() } });
          await finishLogin(data.me, data.message || 'Welcome to Valore Top Up!');
        } catch (err) { setBusy(btn, false); formError(f, err.message); }
        return;
      }
      const phone = String(fd.get('phone') || '').trim();
      const password = String(fd.get('password') || '');
      if (!validPhone(phone)) { formError(f, 'Enter a valid Nigerian phone number (for example 08012345678).'); return; }
      if (!password) { formError(f, 'Enter your password.'); return; }
      setBusy(btn, true, 'Logging in…');
      try {
        const data = await api('/api/login', { method: 'POST', body: { phone, password, deviceId: getDeviceId() } });
        if (data.needsOtp) {
          S.auth.stage = 'otp';
          S.auth.phone = data.phone || phone;
          S.auth.otpFallback = data.otp || '';
          S.auth.smsSent = !!data.smsSent;
          S.auth.otpMessage = data.message || '';
          renderAuthModal();
          return;
        }
        await finishLogin(data.me, data.message || 'Welcome back!');
      } catch (err) { setBusy(btn, false); formError(f, err.message); }
      return;
    }
    if (f.id === 'otp-form') {
      e.preventDefault();
      const code = String(new FormData(f).get('code') || '').trim();
      if (!/^\d{6}$/.test(code)) { formError(f, 'Enter the 6-digit verification code.'); return; }
      const btn = f.querySelector('button[type="submit"]');
      formError(f, '');
      setBusy(btn, true, 'Verifying…');
      try {
        const data = await api('/api/login/verify', { method: 'POST', body: { phone: S.auth ? S.auth.phone : '', code } });
        await finishLogin(data.me, data.message || 'Logged in.');
      } catch (err) { setBusy(btn, false); formError(f, err.message); }
      return;
    }
    if (f.id === 'shop-form') { e.preventDefault(); await handleShopSubmit(f); return; }
    if (f.id === 'pin-form') { e.preventDefault(); await handlePinSubmit(f); return; }
    if (f.id === 'fund-form') { e.preventDefault(); await handleFundSubmit(f); return; }
    if (f.id === 'withdraw-form') { e.preventDefault(); await handleWithdrawSubmit(f); return; }
    if (f.id === 'pin-change-form') { e.preventDefault(); await handlePinChangeSubmit(f); return; }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const root = document.getElementById('modal-root');
      if (root && root.innerHTML.trim()) { closeModal(); }
    }
  });

  /* ================================================================== */
  /* boot                                                                */
  /* ================================================================== */
  let bootJustLoaded = false;
  async function init() {
    const view = document.getElementById('view');
    if (view) view.innerHTML = '<div class="boot-loading" role="status"><span class="spinner" aria-hidden="true"></span><span>Loading Valore Top Up…</span></div>';
    try {
      const boot = await api('/api/bootstrap');
      S.boot = boot;
      setMe(boot.me || { role: null });
    } catch (err) {
      if (view) {
        view.innerHTML = `<div class="panel pad empty" style="margin-top:24px"><span class="empty-ico">${ico('info', 26)}</span><h2 style="font-size:1.4rem">We could not load the shop</h2><p>${esc(err.message || 'Please try again in a moment.')}</p><button type="button" class="btn" data-action="retry-boot">Try again</button></div>`;
      }
      return;
    }
    if (isCustomer()) await refreshCustomer(true);
    bootJustLoaded = true;
    closeModal();
    handleRoute();
  }

  window.addEventListener('hashchange', handleRoute);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isCustomer() && !document.querySelector('#modal-root .modal')) refreshCustomer(true);
  });
  window.setInterval(() => {
    if (document.visibilityState === 'visible' && isCustomer() && !document.querySelector('#modal-root .modal')) refreshCustomer(true);
  }, 30000);

  init();
})();
