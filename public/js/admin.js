'use strict';
(() => {
  /* ================================================================== */
  /* helpers                                                             */
  /* ================================================================== */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]);
  const naira = (n) => '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');
  const usd = (n) => '$' + (Number(n) || 0).toLocaleString('en-US');
  const fmtInt = (n) => (Number(n) || 0).toLocaleString('en-NG');
  function fmtDate(ts) {
    if (!ts) return '—';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function fmtTime(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-NG', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' });
  }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()); }

  const ICONS = {
    lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 6.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15h-.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    mail: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    shield: '<path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13"/><path d="M12 8C10.4 4.3 6.3 4.4 7.5 7.6 8 9 10 8.6 12 8zm0 0c1.6-3.7 5.7-3.6 4.5-.4C16 9 14 8.6 12 8z"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 8h16"/><path d="M15 12.5h5v4h-5a2 2 0 0 1 0-4z"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M6.5 15h4"/>',
    bolt: '<path d="M13.5 2 4.8 13.1c-.4.5 0 1.2.6 1.2h5.2l-1 7.2 8.7-11.1c.4-.5 0-1.2-.6-1.2h-5.2z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    alert: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 9.5v4.5M12 17h.01"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m21 15-5-5L5 20"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
  };
  function ico(name, size) {
    const s = size || 18;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  const TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'giftcards', label: 'Gift Cards', dot: 'pendingGiftCards' },
    { id: 'rates', label: 'Rates' },
    { id: 'prices', label: 'Prices' },
    { id: 'orders', label: 'Orders', dot: 'pendingOrders' },
    { id: 'funding', label: 'Funding' },
    { id: 'withdrawals', label: 'Withdrawals', dot: 'pendingWithdrawals' },
    { id: 'customers', label: 'Customers' },
    { id: 'alerts', label: 'Alerts & Log' },
    { id: 'settings', label: 'Settings' },
  ];
  const tabLabel = (id) => (TABS.find((t) => t.id === id) || { label: 'console' }).label;

  const A = {
    boot: null, me: { role: null }, adminConfigured: false,
    view: 'boot', tab: 'overview', stats: null, data: {},
    filters: { gc: 'pending', orders: 'all', funding: 'all', withdrawals: 'all' },
    priceOpen: { data: true, airtime: false, electricity: false, cable: false },
    auth: { stage: 'login', email: '', retryAt: 0, emailSent: false },
    confirm: null,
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
    window.setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, ms || 4500);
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
  function badge(status) {
    const s = String(status || '').toLowerCase();
    const LABEL = {
      pending: 'Pending', delivered: 'Delivered', failed: 'Failed', completed: 'Completed',
      confirmed: 'Confirmed', paid: 'Paid', rejected: 'Rejected', active: 'Active', suspended: 'Suspended',
    };
    const cls = ['delivered', 'completed', 'confirmed', 'paid', 'active'].includes(s) ? 'ok'
      : s === 'pending' ? 'warn'
      : ['failed', 'rejected', 'suspended'].includes(s) ? 'danger' : '';
    return `<span class="badge ${cls}">${esc(LABEL[s] || s || 'Unknown')}</span>`;
  }
  function serviceItem(name, sub, on) {
    return `<div class="service-item"><span class="svc-dot ${on ? 'on' : ''}"></span><div><b>${esc(name)}</b><span>${esc(sub)}</span></div></div>`;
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
    } catch (e) {
      toast('Could not copy. Select the text and copy it manually.', 'err');
    }
  }

  /* ================================================================== */
  /* modals                                                              */
  /* ================================================================== */
  function openModal(html) {
    const root = document.getElementById('admin-modal-root');
    if (!root) return;
    root.innerHTML = html;
    document.body.style.overflow = 'hidden';
    const target = root.querySelector('[autofocus]') || root.querySelector('input:not([type=hidden]):not([type=checkbox]), select, textarea');
    if (target) window.setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 40);
  }
  function closeModal() {
    const root = document.getElementById('admin-modal-root');
    if (root) root.innerHTML = '';
    document.body.style.overflow = '';
    A.confirm = null;
  }
  function confirmModal(opts) {
    A.confirm = opts.onConfirm || null;
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title">
      <div class="modal-head">
        <div><h3 id="admin-confirm-title">${esc(opts.title)}</h3><p>${esc(opts.text || '')}</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        ${opts.extraHtml || ''}
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button>
          <button type="button" class="btn ${opts.danger ? 'btn-danger' : ''}" data-action="confirm-yes">${esc(opts.confirmLabel || 'Confirm')}</button>
        </div>
      </div>
    </div></div>`);
  }
  function openPhotoModal(src, title) {
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="photo-modal-title">
      <div class="modal-head">
        <div><h3 id="photo-modal-title">${esc(title || 'Gift card photo')}</h3><p>Inspect the card photo carefully before confirming the trade.</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <img class="photo-preview" src="${esc(src)}" alt="${esc(title || 'Gift card photo')}">
        <div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Close</button></div>
      </div>
    </div></div>`);
  }

  /* ================================================================== */
  /* topbar / shell                                                      */
  /* ================================================================== */
  function setShell(visible) {
    const tabs = document.getElementById('admin-tabs');
    const foot = document.getElementById('admin-footer');
    if (tabs) tabs.hidden = !visible;
    if (foot) foot.hidden = !visible;
  }
  function renderTopActions() {
    const el = document.getElementById('admin-top-actions');
    if (!el) return;
    if (A.view === 'console' && A.me.role === 'owner') {
      const email = (A.me.owner && A.me.owner.email) || '';
      el.innerHTML = `<span class="admin-user"><i></i>Sonitex · ${esc(email)}</span><a class="btn btn-on-green btn-sm" href="/">${ico('external', 15)} Open shop</a><button type="button" class="btn btn-on-green btn-sm" data-action="admin-logout">${ico('logout', 15)} Log out</button>`;
    } else {
      el.innerHTML = '<a class="btn btn-on-green btn-sm" href="/">Back to shop</a>';
    }
  }
  function renderTabs() {
    const el = document.getElementById('admin-tabs');
    if (!el) return;
    const stats = A.stats || {};
    el.innerHTML = TABS.map((t) => {
      const n = t.dot ? Number(stats[t.dot] || 0) : 0;
      return `<button type="button" class="admin-tab" data-admin-tab="${t.id}" ${A.tab === t.id ? 'aria-current="page"' : ''}>${esc(t.label)}${n > 0 ? `<span class="badge warn">${fmtInt(n)}</span>` : ''}</button>`;
    }).join('');
  }

  /* ================================================================== */
  /* auth screens                                                        */
  /* ================================================================== */
  function authCard(inner, foot) {
    return `<div class="admin-auth"><div class="panel pad admin-auth-card">${inner}${foot ? `<div class="admin-auth-foot">${foot}</div>` : ''}</div></div>`;
  }
  function setupHTML() {
    return authCard(`
      <span class="auth-lock">${ico('lock', 25)}</span>
      <span class="kicker">One-time setup</span>
      <h1>Create the owner account</h1>
      <p>Welcome to Valore Top Up. This console is only for the owner (Sonitex). Create the single admin login now — the admin email cannot be changed later.</p>
      <form id="setup-form" class="stack mt-2" novalidate>
        <div class="form-error alert-box danger hidden" role="alert"></div>
        <div class="field"><label for="setup-email">Admin email</label><input class="input" id="setup-email" name="email" type="email" autocomplete="username" placeholder="owner@example.com" required></div>
        <div class="field"><label for="setup-password">Admin password</label><input class="input" id="setup-password" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters" minlength="8" required><span class="hint">Use at least 8 characters. You can change it later in Settings.</span></div>
        <div class="field"><label for="setup-password2">Repeat admin password</label><input class="input" id="setup-password2" name="password2" type="password" autocomplete="new-password" placeholder="Repeat the password" required></div>
        <div class="form-actions"><button type="submit" class="btn btn-sun btn-lg btn-block">Create owner account</button></div>
      </form>
    `, 'Admin: Sonitex · No staff or customer sign up here · <a href="/">Back to the shop</a>');
  }
  function loginHTML() {
    const custNote = A.boot && A.boot.me && A.boot.me.role === 'customer'
      ? `<div class="alert-box"><span>${ico('info', 16)} This browser is signed in to the shop as a customer. Owner sign-in is separate and uses the admin email.</span></div>` : '';
    return authCard(`
      <span class="auth-lock">${ico('lock', 25)}</span>
      <span class="kicker">Owner console</span>
      <h1>Owner sign-in</h1>
      <p>Admin: Sonitex. This page is only for the owner of Valore Top Up. Customers should use the shop.</p>
      <form id="admin-login-form" class="stack mt-2" novalidate>
        <div class="form-error alert-box danger hidden" role="alert"></div>
        ${custNote}
        <div class="field"><label for="admin-email">Admin email</label><input class="input" id="admin-email" name="email" type="email" autocomplete="username" placeholder="Admin email address" value="${esc(A.auth.email || '')}" required></div>
        <div class="field"><label for="admin-password">Admin password</label><input class="input" id="admin-password" name="password" type="password" autocomplete="current-password" placeholder="Your admin password" required></div>
        <div class="form-actions"><button type="submit" class="btn btn-sun btn-lg btn-block">${ico('lock', 17)} Log in to console</button></div>
      </form>
      <p class="small muted mt-2">After two wrong passwords, login is paused and a 6-digit verification code is emailed to the admin email.</p>
    `, 'No staff or customer logins here. <a href="/">Back to the shop</a>');
  }
  function otpHTML() {
    const sent = !!A.auth.emailSent;
    const until = A.auth.retryAt ? fmtTime(A.auth.retryAt) : '';
    return authCard(`
      <span class="auth-lock">${ico('mail', 25)}</span>
      <span class="kicker">Verify it’s you</span>
      <h1>Admin login paused</h1>
      <p>Too many wrong admin passwords were entered. To keep the console safe, log in is paused for 15 minutes or until the 6-digit code is entered.</p>
      <form id="admin-otp-form" class="stack mt-2" novalidate>
        <div class="form-error alert-box danger hidden" role="alert"></div>
        ${sent
          ? `<div class="alert-box ok"><span>${ico('mail', 17)} We emailed a 6-digit verification code to the admin email <b>${esc(A.auth.email || 'on file')}</b>. It expires in 10 minutes.</span></div>`
          : `<div class="alert-box warn"><span>${ico('alert', 17)} Email delivery is not connected yet, so the code could not be emailed. The pause lifts by itself at ${esc(until || 'the end of 15 minutes')}. For security the code is never shown on screen.</span></div>`}
        <div class="field"><label for="admin-otp">6-digit verification code</label><input class="input otp-input" id="admin-otp" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" required><span class="hint">Enter the code sent to the admin email. It is never displayed in this console.</span></div>
        <div class="form-actions"><button type="submit" class="btn btn-sun btn-lg btn-block">Verify &amp; enter console</button></div>
      </form>
      <div class="center mt-2"><button type="button" class="btn-link" data-action="auth-back-login">Back to sign in</button></div>
    `, 'Admin: Sonitex · <a href="/">Back to the shop</a>');
  }
  function renderAuth() {
    A.view = 'auth';
    closeModal();
    setShell(false);
    renderTopActions();
    const view = document.getElementById('admin-view');
    if (!view) return;
    if (A.auth.stage === 'setup' && !A.adminConfigured) view.innerHTML = setupHTML();
    else if (A.auth.stage === 'otp') view.innerHTML = otpHTML();
    else view.innerHTML = loginHTML();
  }

  /* ================================================================== */
  /* console entry / tabs                                                */
  /* ================================================================== */
  function enterConsole() {
    A.view = 'console';
    closeModal();
    setShell(true);
    renderTopActions();
    let tab = String(window.location.hash || '').replace(/^#\/?/, '');
    if (!TABS.some((t) => t.id === tab)) tab = 'overview';
    openTab(tab, { scrollTop: false });
  }
  function leaveToLogin(msg) {
    A.me = { role: null };
    A.stats = null;
    A.data = {};
    A.auth = { stage: A.adminConfigured ? 'login' : 'setup', email: '', retryAt: 0, emailSent: false };
    A.view = 'auth';
    closeModal();
    setShell(false);
    renderTopActions();
    renderAuth();
    if (msg) toast(msg, 'info', 5200);
  }

  async function loadTab(tab) {
    if (tab === 'overview') { const r = await api('/api/admin/overview'); A.data.overview = r.stats; }
    else if (tab === 'giftcards') { const r = await api('/api/admin/giftcards'); A.data.giftcards = r.giftCards || []; }
    else if (tab === 'rates') { const r = await api('/api/admin/giftcard-rates'); A.data.rates = { rates: r.rates || {}, spread: r.spread }; }
    else if (tab === 'prices') { const r = await api('/api/admin/products'); A.data.products = r.products || []; }
    else if (tab === 'orders') { const r = await api('/api/admin/transactions'); A.data.transactions = r.transactions || []; }
    else if (tab === 'funding') { const r = await api('/api/admin/funding'); A.data.funding = r.funding || []; }
    else if (tab === 'withdrawals') { const r = await api('/api/admin/withdrawals'); A.data.withdrawals = r.withdrawals || []; }
    else if (tab === 'customers') { const r = await api('/api/admin/customers'); A.data.customers = r.customers || []; }
    else if (tab === 'alerts') {
      const [al, lg] = await Promise.all([api('/api/admin/alerts'), api('/api/admin/log')]);
      A.data.alerts = al.alerts || []; A.data.log = lg.log || [];
    } else if (tab === 'settings') { const r = await api('/api/admin/settings'); A.data.settings = r.settings || {}; }
  }
  function handleLoadError(err) {
    if (err && (err.status === 401 || err.status === 403)) {
      leaveToLogin('Your owner session ended or was replaced. Please log in again.');
      return;
    }
    const view = document.getElementById('admin-view');
    if (view) {
      view.innerHTML = `<div class="panel pad empty" style="margin-top:20px"><span class="empty-ico">${ico('alert', 26)}</span><h2 style="font-size:1.3rem">Could not load this section</h2><p>${esc((err && err.message) || 'Please try again.')}</p><button type="button" class="btn" data-action="reload-tab">Try again</button></div>`;
    }
    renderTabs();
  }
  let loadSeq = 0;
  async function openTab(tab, opts) {
    const o = opts || {};
    if (!TABS.some((t) => t.id === tab)) tab = 'overview';
    A.tab = tab;
    try { window.history.replaceState(null, '', '#' + tab); } catch (e) { /* ignore */ }
    renderTabs();
    const view = document.getElementById('admin-view');
    if (!view) return;
    if (o.scrollTop) window.scrollTo({ top: 0, behavior: 'auto' });
    view.innerHTML = `<div class="boot-loading" role="status"><span class="spinner" aria-hidden="true"></span><span>Loading ${esc(tabLabel(tab))}…</span></div>`;
    const seq = ++loadSeq;
    try { await loadTab(tab); } catch (err) { if (seq !== loadSeq) return; handleLoadError(err); return; }
    if (seq !== loadSeq || A.tab !== tab) return;
    if (tab === 'overview') A.stats = A.data.overview;
    renderTabs();
    renderTab();
    if (tab !== 'overview') refreshStats();
  }
  async function refreshCurrent() {
    const tab = A.tab;
    try { await loadTab(tab); } catch (err) { handleLoadError(err); return; }
    if (A.tab !== tab) return;
    if (tab === 'overview') A.stats = A.data.overview;
    renderTabs();
    renderTab();
    if (tab !== 'overview') refreshStats();
  }
  async function refreshStats() {
    try {
      const r = await api('/api/admin/overview');
      A.stats = r.stats;
      if (A.data.overview) A.data.overview = r.stats;
      renderTabs();
    } catch (e) { /* badge counts are not critical */ }
  }
  function reloadCurrent() {
    if (A.view !== 'console') { window.location.reload(); return; }
    const tab = A.tab;
    renderTabs();
    const view = document.getElementById('admin-view');
    if (view) view.innerHTML = `<div class="boot-loading" role="status"><span class="spinner" aria-hidden="true"></span><span>Refreshing ${esc(tabLabel(tab))}…</span></div>`;
    refreshCurrent();
  }

  async function runMutation(opts) {
    if (opts.btn) setBusy(opts.btn, true, opts.busy || 'Working…');
    try {
      const data = await api(opts.path, { method: 'POST', body: opts.body || {} });
      toast(data.message || opts.ok || 'Saved.', 'ok', 5200);
      await refreshCurrent();
      return data;
    } catch (err) {
      if (opts.btn) setBusy(opts.btn, false);
      if (err && (err.status === 401 || err.status === 403)) {
        leaveToLogin('Your owner session ended or was replaced. Please log in again.');
        return null;
      }
      toast((err && err.message) || 'Something went wrong.', 'err', 6500);
      return null;
    }
  }
  function renderTab() {
    const view = document.getElementById('admin-view');
    if (!view) return;
    let html = '';
    if (A.tab === 'overview') html = renderOverview();
    else if (A.tab === 'giftcards') html = renderGiftCards();
    else if (A.tab === 'rates') html = renderRates();
    else if (A.tab === 'prices') html = renderPrices();
    else if (A.tab === 'orders') html = renderOrders();
    else if (A.tab === 'funding') html = renderFunding();
    else if (A.tab === 'withdrawals') html = renderWithdrawals();
    else if (A.tab === 'customers') html = renderCustomers();
    else if (A.tab === 'alerts') html = renderAlerts();
    else if (A.tab === 'settings') html = renderSettings();
    view.innerHTML = html;
  }

  /* ================================================================== */
  /* OVERVIEW                                                            */
  /* ================================================================== */
  function renderOverview() {
    const s = A.data.overview || A.stats || {};
    const svc = (A.boot && A.boot.settings && A.boot.settings.services) || {};
    const pay = svc.payments || {};
    const byDay = Array.isArray(s.commissionByDay) ? s.commissionByDay : [];
    const workBtn = (tab, label, count, highlight) => `<button type="button" class="btn btn-sm ${highlight ? '' : 'btn-soft'}" data-admin-tab="${tab}">${esc(label)} (${fmtInt(count)})</button>`;
    return `
    <div class="page-title-row">
      <div>
        <span class="kicker">Owner console</span>
        <h1>Overview</h1>
        <p>Signed in as Sonitex · ${esc((A.me.owner && A.me.owner.email) || '')}. Only the owner can see this console.</p>
      </div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>

    <div class="stats-grid">
      <div class="stat-card highlight">
        <div class="stat-label">Commission today</div>
        <div class="stat-value">${naira(s.todayCommissionNaira)}</div>
        <div class="stat-sub">All-time: ${naira(s.totalCommissionNaira)} · ${fmtInt(s.completedGiftCards)} completed trade(s)</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Customers</div>
        <div class="stat-value">${fmtInt(s.customers)}</div>
        <div class="stat-sub">Wallet balances held: ${naira(s.totalBalanceNaira)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pending top-up orders</div>
        <div class="stat-value">${fmtInt(s.pendingOrders)}</div>
        <div class="stat-sub">Waiting for VTpass or your decision</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pending gift cards</div>
        <div class="stat-value">${fmtInt(s.pendingGiftCards)}</div>
        <div class="stat-sub">Codes: ${fmtInt(s.pendingCodeGiftCards)} · Photos: ${fmtInt(s.pendingPhotoGiftCards)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pending withdrawals</div>
        <div class="stat-value">${fmtInt(s.pendingWithdrawals)}</div>
        <div class="stat-sub">Bank payouts waiting for you</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pending funding</div>
        <div class="stat-value">${fmtInt(s.pendingFundings)}</div>
        <div class="stat-sub">Credited only by signed provider webhooks</div>
      </div>
    </div>

    <div class="admin-section">
      <div class="panel-title"><h3>Work waiting for you</h3><span class="small muted">One tap opens the section</span></div>
      <div class="row wrap">
        ${workBtn('giftcards', 'Review gift cards', s.pendingGiftCards, Number(s.pendingGiftCards) > 0)}
        ${workBtn('orders', 'Check pending orders', s.pendingOrders, Number(s.pendingOrders) > 0)}
        ${workBtn('withdrawals', 'Review withdrawals', s.pendingWithdrawals, Number(s.pendingWithdrawals) > 0)}
        ${workBtn('funding', 'Funding requests', s.pendingFundings, false)}
      </div>
    </div>

    <div class="admin-section">
      <div class="panel-title"><h3>Connected services</h3><span class="small muted">Keys stay on the server and are shown masked only</span></div>
      <div class="service-grid">
        ${serviceItem('VTpass', s.vtpassConfigured ? 'Connected — top-ups are sent to VTpass' : 'Not connected — orders stay pending for you', !!s.vtpassConfigured)}
        ${serviceItem('Prestmit', s.prestmitConfigured ? 'Keys saved — auto verification still off; codes wait for you' : 'Not connected — code sales wait for you', !!s.prestmitConfigured)}
        ${serviceItem('Paystack funding', pay.Paystack ? 'Connected — signed webhooks can credit wallets' : 'Not connected — add PAYSTACK_SECRET_KEY on the server', !!pay.Paystack)}
        ${serviceItem('Flutterwave funding', pay.Flutterwave ? 'Connected — signed webhooks can credit wallets' : 'Not connected — add FLUTTERWAVE_WEBHOOK_HASH on the server', !!pay.Flutterwave)}
        ${serviceItem('Monnify funding', pay.Monnify ? 'Connected — signed webhooks can credit wallets' : 'Not connected — add MONNIFY_SECRET_KEY on the server', !!pay.Monnify)}
        ${serviceItem('Email (Resend)', svc.email ? 'Connected — pause codes can be emailed' : 'Not connected — add RESEND_API_KEY on the server', !!svc.email)}
        ${serviceItem('SMS (Termii)', svc.sms ? 'Connected — new-device codes go by SMS' : 'Not connected — add TERMII_API_KEY on the server', !!svc.sms)}
      </div>
    </div>

    <div class="admin-section">
      <div class="panel-title"><h3>Gift card commission by day</h3><span class="badge">${byDay.length} day(s)</span></div>
      ${byDay.length
        ? `<div class="table-wrap"><table class="data-table small-table">
            <thead><tr><th>Day (Lagos)</th><th class="num">Completed trades</th><th class="num">Commission</th></tr></thead>
            <tbody>${byDay.map((d) => `<tr><td><b>${esc(d.day)}</b></td><td class="num">${fmtInt(d.trades)}</td><td class="num"><b>${naira(d.commissionNaira)}</b></td></tr>`).join('')}</tbody>
          </table></div>`
        : '<div class="panel flat pad"><p class="small muted">No completed gift-card trades yet. Commission appears here for each day after you confirm a trade — it is the Prestmit rate minus the customer payout, times the card value.</p></div>'}
    </div>`;
  }

  /* ================================================================== */
  /* GIFT CARDS                                                          */
  /* ================================================================== */
  const BRAND_STYLE = {
    'Apple / iTunes': { letter: 'A', bg: '#26282E', color: '#FFFFFF' },
    Steam: { letter: 'S', bg: '#1B3A57', color: '#9BD7FF' },
    'Razer Gold': { letter: 'R', bg: '#15351F', color: '#5BE06B' },
    Amazon: { letter: 'a', bg: '#2B2117', color: '#FFB84D' },
    'Google Play': { letter: 'G', bg: '#1B2738', color: '#7FE3B0' },
  };
  function brandIcon(brand) {
    const m = BRAND_STYLE[brand] || { letter: '?', bg: '#22352B', color: '#FFFFFF' };
    return `<span class="gc-ico" style="background:${m.bg};color:${m.color};font-weight:900;font-size:1rem" aria-hidden="true">${esc(m.letter)}</span>`;
  }
  function filterRow(action, items, active) {
    return `<div class="filter-row" role="tablist">${items.map(([id, label, count]) => `<button type="button" class="filter-btn ${active === id ? 'active' : ''}" data-action="${action}" data-value="${id}" role="tab" aria-selected="${active === id}">${esc(label)} (${fmtInt(count)})</button>`).join('')}</div>`;
  }

  function renderGiftCards() {
    const all = A.data.giftcards || [];
    const pending = all.filter((g) => g.status === 'pending').length;
    const completed = all.filter((g) => g.status === 'completed').length;
    const rejected = all.filter((g) => g.status === 'rejected').length;
    const filter = A.filters.gc;
    let list = filter === 'all' ? all.slice() : all.filter((g) => g.status === filter);
    list.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.createdAt - a.createdAt);
    const chips = filterRow('gc-filter', [['pending', 'Pending', pending], ['completed', 'Completed', completed], ['rejected', 'Rejected', rejected], ['all', 'All', all.length]], filter);

    const cards = list.map((g) => {
      const isPending = g.status === 'pending';
      const cust = g.customer || {};
      const isCode = g.kind === 'code';
      const decisionNote = isCode
        ? 'Check that the code is valid and unused before confirming. Prestmit auto-verification is not connected yet, so every code sale waits for you.'
        : 'Open the photo and check the card carefully before confirming.';
      const attachment = isCode
        ? (g.cardCode
            ? `<span class="code-block">${esc(g.cardCode)}</span> <button type="button" class="btn btn-soft btn-sm" data-action="copy" data-copy="${esc(g.cardCode)}">${ico('copy', 15)} Copy</button>`
            : '<span class="muted">No code on record</span>')
        : (g.photoUrl
            ? `<img class="thumb" src="${esc(g.photoUrl)}" alt="Gift card photo for trade #${g.id}" loading="lazy" data-action="view-photo" data-src="${esc(g.photoUrl)}" data-title="Gift card photo — trade #${g.id}">`
            : '<span class="muted">No photo on record</span>');
      return `<article class="trade-card ${isPending ? 'pending' : ''}">
        <div class="trade-head">
          <div class="trade-title">
            ${brandIcon(g.brand)}
            <div>
              <b>${esc(g.brand)} · ${esc(g.country)} · ${usd(g.faceValue)} × ${fmtInt(g.quantity)}</b>
              <span>Trade #${g.id} · ${isCode ? 'Card code' : 'Card photo'} · ${fmtDate(g.createdAt)}<br>${esc(cust.name || 'Customer')} · ${esc(cust.phone || '—')}</span>
            </div>
          </div>
          <div class="trade-money">
            <b>${naira(g.payoutNaira)}</b>
            <span>payout to customer</span>
            <div style="margin-top:5px">${badge(g.status)}</div>
          </div>
        </div>
        <div class="trade-body">
          <div class="trade-facts">
            <div class="fact"><span>Customer rate</span><b>${naira(g.customerRateNaira)} / $1</b></div>
            <div class="fact"><span>Prestmit rate</span><b>${naira(g.prestmitRate)} / $1</b></div>
            <div class="fact"><span>Your commission</span><b class="comm">${naira(g.commissionNaira)}</b></div>
            <div class="fact"><span>Payout</span><b>${g.payoutCredited ? 'Credited to wallet once' : isPending ? 'Not credited yet' : 'Not paid'}</b></div>
            <div class="fact"><span>Last update</span><b>${fmtDate(g.completedAt || g.updatedAt || g.createdAt)}</b></div>
            <div class="fact" style="grid-column:1/-1"><span>${isCode ? 'Card code' : 'Card photo'}</span><b>${attachment}</b></div>
          </div>
        </div>
        <div class="trade-actions">
          ${isPending
            ? `<button type="button" class="btn btn-ok btn-sm" data-action="gc-confirm" data-id="${g.id}">${ico('check', 15)} Confirm &amp; pay ${naira(g.payoutNaira)}</button>
               <button type="button" class="btn btn-danger btn-sm" data-action="gc-reject" data-id="${g.id}">${ico('x', 15)} Reject trade</button>
               <span class="small muted">${esc(decisionNote)}</span>`
            : `<span class="small muted">Decision saved. ${g.payoutCredited ? 'Payout credited once.' : 'No payout made.'}</span>`}
        </div>
      </article>`;
    }).join('');

    return `
    <div class="page-title-row">
      <div><span class="kicker">Gift cards</span><h1>Gift card trades</h1><p>Review every code and photo sale. Confirming credits the customer's payout to their wallet once; commission is recorded per trade and per day.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    ${chips}
    ${list.length ? `<div class="trade-list">${cards}</div>` : `<div class="panel flat pad empty"><span class="empty-ico">${ico('gift', 26)}</span><b>No ${filter === 'all' ? '' : esc(filter)} gift card trades</b><p>When a customer submits a card code or photo it appears here for your decision.</p></div>`}`;
  }

  /* ================================================================== */
  /* RATES                                                               */
  /* ================================================================== */
  function renderRates() {
    const data = A.data.rates || { rates: {}, spread: 0 };
    const rates = data.rates || {};
    const spread = Number(data.spread || 0);
    const brands = (A.boot && A.boot.giftBrands && A.boot.giftBrands.length) ? A.boot.giftBrands : Object.keys(rates);
    const countries = (A.boot && A.boot.giftCountries && A.boot.giftCountries.length) ? A.boot.giftCountries : [];
    const exampleCustomer = Math.floor((1000 * (100 - spread)) / 100);
    const rows = brands.map((brand) => {
      const cells = countries.map((country) => {
        const cell = (rates[brand] || {})[country];
        if (!cell || cell.prestmit == null) {
          return `<td><button type="button" class="rate-edit" data-action="edit-rate" data-brand="${esc(brand)}" data-country="${esc(country)}" data-rate=""><b class="muted">Not set</b><small>Click to add</small></button></td>`;
        }
        return `<td><button type="button" class="rate-edit" data-action="edit-rate" data-brand="${esc(brand)}" data-country="${esc(country)}" data-rate="${esc(cell.prestmit)}" title="Edit Prestmit rate for ${esc(brand)} ${esc(country)}"><b>${naira(cell.prestmit)}</b><small>→ ${naira(cell.customer)}</small></button></td>`;
      }).join('');
      return `<tr><td><b>${esc(brand)}</b></td>${cells}</tr>`;
    }).join('');

    return `
    <div class="page-title-row">
      <div><span class="kicker">Gift card rates</span><h1>Prestmit rates &amp; your spread</h1><p>The customer payout rate is the Prestmit rate minus your spread percent, rounded down. Only the customer payout rate is shown in the shop; Prestmit rates and your spread stay private here.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>

    <section class="panel pad mb-3">
      <div class="panel-title"><h3>Your spread</h3><span class="badge">${esc(spread)}%</span></div>
      <form id="spread-form" class="spread-panel" novalidate>
        <div class="field grow">
          <label for="spread-input">Spread percent (0–100, whole number)</label>
          <input class="input" id="spread-input" name="spread" type="number" min="0" max="100" step="1" value="${esc(spread)}" required>
          <span class="hint">Example: a Prestmit rate of ₦1,000 per $1 becomes ${naira(exampleCustomer)} per $1 for the customer at ${esc(spread)}%.</span>
        </div>
        <div><button type="submit" class="btn">Save spread</button></div>
      </form>
      <div class="form-error alert-box danger hidden mt-2" role="alert" id="spread-error"></div>
    </section>

    <section class="panel pad">
      <div class="panel-title"><h3>Rate table</h3><span class="small muted">Each cell shows Prestmit rate → customer payout per $1. Click a cell to edit the Prestmit rate.</span></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Brand</th>${countries.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }

  function openRateModal(brand, country, currentRate) {
    const spread = (A.data.rates && A.data.rates.spread) || 0;
    openModal(`<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true" aria-labelledby="rate-modal-title">
      <div class="modal-head">
        <div><h3 id="rate-modal-title">Edit Prestmit rate</h3><p>${esc(brand)} · ${esc(country)} · naira per $1</p></div>
        <button type="button" class="modal-x" data-action="close-modal" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <form id="rate-modal-form" class="stack" data-brand="${esc(brand)}" data-country="${esc(country)}" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          <div class="field">
            <label for="rate-input">Prestmit rate (₦ per $1)</label>
            <input class="input" id="rate-input" name="prestitRate" type="number" min="1" max="1000000" step="1" value="${currentRate != null && currentRate !== '' ? esc(currentRate) : ''}" required autofocus>
            <span class="hint">The customer sees this rate minus your ${esc(spread)}% spread. This is the rate used for new trades only.</span>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn">Save rate</button>
          </div>
        </form>
      </div>
    </div></div>`);
  }

  /* ================================================================== */
  /* PRICES                                                              */
  /* ================================================================== */
  const PRICE_GROUPS = [
    { kind: 'data', title: 'Data bundles', note: 'Home “Today’s data prices” and the Data shop use these prices.' },
    { kind: 'airtime', title: 'Airtime presets', note: 'Airtime face values are fixed; only the amount charged changes.' },
    { kind: 'electricity', title: 'Electricity token amounts', note: 'Token face values are fixed; only the amount charged changes.' },
    { kind: 'cable', title: 'Cable TV packages', note: 'One-month packages for DSTV, GOtv and Startimes.' },
  ];
  function renderPrices() {
    const products = A.data.products || [];
    const groupsHtml = PRICE_GROUPS.map((grp) => {
      const items = products.filter((p) => p.kind === grp.kind);
      const overrides = items.filter((p) => p.isOverride).length;
      const rows = items.map((p) => `<tr>
        <td><b>${esc(p.label)}</b><span class="sub-line">${esc(p.id)}</span></td>
        <td class="num">${naira(p.basePriceNaira)}</td>
        <td>
          <form class="price-edit-form" data-price-form data-id="${esc(p.id)}" novalidate>
            <input class="input" type="number" name="priceNaira" min="1" max="10000000" step="1" value="${esc(p.priceNaira)}" aria-label="Customer price for ${esc(p.label)}" required>
            <button type="submit" class="btn btn-soft btn-sm">Save</button>
            ${p.isOverride ? `<button type="button" class="btn btn-ghost btn-sm" data-action="reset-price" data-id="${esc(p.id)}" data-base="${esc(p.basePriceNaira)}" data-label="${esc(p.label)}">Reset</button>` : ''}
          </form>
        </td>
        <td>${p.isOverride ? '<span class="override-tag">Custom</span>' : '<span class="badge">Default</span>'}</td>
      </tr>`).join('');
      return `<details class="price-group" data-price-group="${grp.kind}" ${A.priceOpen[grp.kind] ? 'open' : ''}>
        <summary>${esc(grp.title)} <span>${items.length} product${items.length === 1 ? '' : 's'} · ${overrides} custom price${overrides === 1 ? '' : 's'}</span></summary>
        <div class="table-wrap" style="border:0;border-top:1px solid var(--line);border-radius:0">
          <table class="data-table">
            <thead><tr><th>Product</th><th class="num">Default</th><th>Customer price (₦)</th><th>Status</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="4" class="muted">No products in this group.</td></tr>'}</tbody>
          </table>
        </div>
      </details>`;
    }).join('');

    return `
    <div class="page-title-row">
      <div><span class="kicker">Pricing</span><h1>Change any price</h1><p>Every data plan, airtime preset, electricity amount and cable package can be repriced. The customer is charged your price; VTpass still receives the original bundle value or face value.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    <div class="alert-box mb-3"><span>${ico('info', 16)} Changes take effect immediately on the shop and Home page. Customers need at least ₦10,000 order total to be asked for their PIN — that is based on the price you set here.</span></div>
    ${groupsHtml}`;
  }

  /* ================================================================== */
  /* ORDERS                                                              */
  /* ================================================================== */
  const TX_TYPE_LABEL = {
    data: 'Data', airtime: 'Airtime', electricity: 'Electricity', cable: 'Cable TV',
    funding: 'Wallet funding', refund: 'Refund', giftcard: 'Gift card sale',
  };
  const PURCHASE_TYPES = ['data', 'airtime', 'electricity', 'cable'];
  const isPurchase = (t) => PURCHASE_TYPES.includes(t.type);

  function renderOrders() {
    const all = A.data.transactions || [];
    const counts = {
      all: all.length,
      pending: all.filter((t) => isPurchase(t) && t.status === 'pending').length,
      delivered: all.filter((t) => isPurchase(t) && t.status === 'delivered').length,
      failed: all.filter((t) => isPurchase(t) && t.status === 'failed').length,
      refund: all.filter((t) => t.type === 'refund').length,
    };
    const filter = A.filters.orders;
    let list = all;
    if (filter === 'pending' || filter === 'delivered' || filter === 'failed') list = all.filter((t) => isPurchase(t) && t.status === filter);
    else if (filter === 'refund') list = all.filter((t) => t.type === 'refund');

    const chips = filterRow('orders-filter', [
      ['all', 'All', counts.all], ['pending', 'Pending orders', counts.pending], ['delivered', 'Delivered', counts.delivered],
      ['failed', 'Failed', counts.failed], ['refund', 'Refunds', counts.refund],
    ], filter);

    const rows = list.map((t) => {
      const d = t.details || {};
      const vt = d.vtpass || {};
      const reqId = vt.requestId || vt.transactionId || '';
      const token = t.token || vt.token || '';
      const credit = t.direction === 'credit' || t.type === 'refund' || t.type === 'giftcard';
      const cust = t.customer || {};
      const canAct = isPurchase(t) && t.status === 'pending';
      const detailLines = [];
      if (reqId) detailLines.push(`<span class="sub-line">VTpass request: <span class="mono">${esc(reqId)}</span></span>`);
      if (vt.message && t.status === 'failed') detailLines.push(`<span class="sub-line">VTpass: ${esc(vt.message)}</span>`);
      if (token) detailLines.push(`<span class="sub-line" style="margin-top:6px"><span class="code-block">${esc(token)}</span> <button type="button" class="btn btn-soft btn-sm" data-action="copy" data-copy="${esc(token)}">${ico('copy', 15)} Copy token</button></span>`);
      const actions = canAct
        ? `<div class="table-actions">
            <button type="button" class="btn btn-soft btn-sm" data-action="order-requery" data-id="${t.id}" ${reqId ? '' : 'disabled title="No VTpass request id yet"'}>Requery</button>
            <button type="button" class="btn btn-ok btn-sm" data-action="order-deliver" data-id="${t.id}">Delivered</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="order-fail" data-id="${t.id}">Failed</button>
          </div>`
        : `<span class="small muted">${isPurchase(t) ? 'Final' : '—'}</span>`;
      return `<tr>
        <td><b>#${t.id}</b></td>
        <td>${esc(TX_TYPE_LABEL[t.type] || t.type)}</td>
        <td><b>${esc(cust.name || '—')}</b><span class="sub-line">${esc(cust.phone || '')}</span></td>
        <td><b>${esc(t.description || '—')}</b>${detailLines.join('')}</td>
        <td class="num"><b style="${credit ? 'color:var(--ok)' : ''}">${credit ? '+' : '−'}${naira(t.amountNaira)}</b></td>
        <td>${badge(t.status)}${t.refunded ? ' <span class="badge ok">Refunded</span>' : ''}</td>
        <td>${fmtDate(t.createdAt)}</td>
        <td>${actions}</td>
      </tr>`;
    }).join('');

    return `
    <div class="page-title-row">
      <div><span class="kicker">Orders &amp; transactions</span><h1>Orders</h1><p>Every top-up order, wallet funding, refund and gift-card payout. Pending top-up orders can be requeried at VTpass or decided by you.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    ${chips}
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>#</th><th>Type</th><th>Customer</th><th>Details</th><th class="num">Amount</th><th>Status</th><th>When</th><th>Actions</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="8" class="muted">No records for this filter yet.</td></tr>'}</tbody>
      </table>
    </div>
    <p class="small muted mt-2">Requery asks VTpass for the final status of a pending order. Marking a pending order <b>Failed</b> refunds the customer automatically, once. Mark <b>Delivered</b> only after you have confirmed the service was delivered outside VTpass.</p>`;
  }

  /* ================================================================== */
  /* FUNDING                                                             */
  /* ================================================================== */
  function renderFunding() {
    const all = A.data.funding || [];
    const counts = {
      all: all.length,
      pending: all.filter((f) => f.status === 'pending').length,
      confirmed: all.filter((f) => f.status === 'confirmed').length,
      failed: all.filter((f) => f.status === 'failed').length,
    };
    const filter = A.filters.funding;
    const list = filter === 'all' ? all : all.filter((f) => f.status === filter);
    const chips = filterRow('funding-filter', [
      ['all', 'All', counts.all], ['pending', 'Pending', counts.pending], ['confirmed', 'Confirmed', counts.confirmed], ['failed', 'Failed', counts.failed],
    ], filter);
    const rows = list.map((f) => {
      const cust = f.customer || {};
      return `<tr>
        <td><b class="mono">${esc(f.ref)}</b></td>
        <td><b>${esc(cust.name || '—')}</b><span class="sub-line">${esc(cust.phone || '')}</span></td>
        <td class="num"><b>${naira(f.amountNaira)}</b></td>
        <td>${esc(f.method)}</td>
        <td>${badge(f.status)}</td>
        <td>${fmtDate(f.createdAt)}</td>
        <td>${f.creditedAt ? fmtDate(f.creditedAt) : '—'}${f.providerRef ? `<span class="sub-line mono">${esc(f.providerRef)}</span>` : ''}</td>
      </tr>`;
    }).join('');
    return `
    <div class="page-title-row">
      <div><span class="kicker">Wallet funding</span><h1>Funding requests</h1><p>Every funding request and its provider confirmation.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    <div class="alert-box mb-3"><span>${ico('shield', 16)} A wallet is credited only when the payment provider sends a signed webhook confirming the payment — once per payment request. There is no manual credit button, and screenshots or manual confirmation are never accepted.</span></div>
    ${chips}
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Reference</th><th>Customer</th><th class="num">Amount</th><th>Provider</th><th>Status</th><th>Requested</th><th>Confirmed by provider</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" class="muted">No funding requests for this filter yet.</td></tr>'}</tbody>
      </table>
    </div>`;
  }

  /* ================================================================== */
  /* WITHDRAWALS                                                         */
  /* ================================================================== */
  function renderWithdrawals() {
    const all = A.data.withdrawals || [];
    const counts = {
      all: all.length,
      pending: all.filter((w) => w.status === 'pending').length,
      paid: all.filter((w) => w.status === 'paid').length,
      rejected: all.filter((w) => w.status === 'rejected').length,
    };
    const filter = A.filters.withdrawals;
    const list = filter === 'all' ? all : all.filter((w) => w.status === filter);
    const chips = filterRow('withdraw-filter', [
      ['all', 'All', counts.all], ['pending', 'Pending', counts.pending], ['paid', 'Paid', counts.paid], ['rejected', 'Rejected', counts.rejected],
    ], filter);
    const rows = list.map((w) => {
      const cust = w.customer || {};
      const pending = w.status === 'pending';
      return `<tr>
        <td><b>#${w.id}</b></td>
        <td><b>${esc(cust.name || '—')}</b><span class="sub-line">${esc(cust.phone || '')}</span></td>
        <td class="num"><b>${naira(w.amountNaira)}</b></td>
        <td>${badge(w.status)}</td>
        <td>${fmtDate(w.createdAt)}</td>
        <td>${w.paidAt ? fmtDate(w.paidAt) : '—'}</td>
        <td>${pending
          ? `<div class="table-actions">
              <button type="button" class="btn btn-ok btn-sm" data-action="withdraw-paid" data-id="${w.id}" data-amount="${esc(w.amountNaira)}">${ico('check', 15)} Mark paid</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="withdraw-reject" data-id="${w.id}" data-amount="${esc(w.amountNaira)}">${ico('x', 15)} Reject</button>
            </div>`
          : `<span class="small muted">Final</span>`}</td>
      </tr>`;
    }).join('');
    return `
    <div class="page-title-row">
      <div><span class="kicker">Payouts</span><h1>Withdrawals</h1><p>The amount is held from the customer's wallet when they request it. Pay the customer from your bank, then mark it paid. Rejecting returns the money to their wallet.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    ${chips}
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>#</th><th>Customer</th><th class="num">Amount</th><th>Status</th><th>Requested</th><th>Paid</th><th>Actions</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" class="muted">No withdrawal requests for this filter yet.</td></tr>'}</tbody>
      </table>
    </div>`;
  }

  /* ================================================================== */
  /* CUSTOMERS                                                           */
  /* ================================================================== */
  function renderCustomers() {
    const list = A.data.customers || [];
    const rows = list.map((c) => `<tr>
      <td><b>${esc(c.name)}</b><span class="sub-line">#${c.id}</span></td>
      <td class="mono">${esc(c.phone)}</td>
      <td class="num"><b>${naira(c.balanceNaira)}</b></td>
      <td class="num">${fmtInt(c.ordersCount)}</td>
      <td>${c.hasPin ? '<span class="badge ok">Set</span>' : '<span class="badge warn">Not set</span>'}</td>
      <td>${badge(c.status)}</td>
      <td>${fmtDate(c.createdAt)}</td>
    </tr>`).join('');
    return `
    <div class="page-title-row">
      <div><span class="kicker">Customers</span><h1>Registered customers</h1><p>Customers can only sign up from the shop. There is no staff or customer sign up on the admin page.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Customer</th><th>Phone</th><th class="num">Wallet balance</th><th class="num">Orders</th><th>Transaction PIN</th><th>Status</th><th>Joined</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" class="muted">No customers have signed up yet.</td></tr>'}</tbody>
      </table>
    </div>`;
  }

  /* ================================================================== */
  /* ALERTS & LOG                                                        */
  /* ================================================================== */
  function alertIcon(kind) {
    if (kind === 'failed-login') return `<span class="feed-ico danger">${ico('lock', 15)}</span>`;
    if (kind === 'withdrawal') return `<span class="feed-ico warn">${ico('cash', 15)}</span>`;
    if (kind === 'balance') return `<span class="feed-ico ok">${ico('wallet', 15)}</span>`;
    return `<span class="feed-ico">${ico('info', 15)}</span>`;
  }
  function renderAlerts() {
    const alerts = A.data.alerts || [];
    const log = A.data.log || [];
    const alertHtml = alerts.map((a) => `<div class="feed-item">
      ${alertIcon(a.kind)}
      <div class="feed-main">
        <p>${esc(a.message)}</p>
        <div class="feed-meta"><span class="badge ${a.kind === 'failed-login' ? 'danger' : a.kind === 'withdrawal' ? 'warn' : 'ok'}">${esc(a.kind)}</span><span>${fmtDate(a.at)}</span></div>
      </div>
    </div>`).join('');
    const logHtml = log.map((l) => `<div class="feed-item">
      <span class="feed-ico ok">${ico('list', 15)}</span>
      <div class="feed-main">
        <p>${esc(l.detail || l.action)}</p>
        <div class="feed-meta"><b>${esc(l.actor || 'Sonitex')}</b><span class="mono">${esc(l.action)}</span><span>${fmtDate(l.at)}</span></div>
      </div>
    </div>`).join('');
    return `
    <div class="page-title-row">
      <div><span class="kicker">Security &amp; history</span><h1>Alerts &amp; action log</h1><p>Alerts flag big withdrawals, balance changes and repeated failed logins. The action log records every important admin decision.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    <div class="alerts-log-grid">
      <section class="panel pad">
        <div class="panel-title"><h3>Alerts</h3><span class="badge ${alerts.length ? 'warn' : ''}">${fmtInt(alerts.length)}</span></div>
        <div class="feed">${alertHtml || '<p class="small muted">No alerts yet. Big withdrawals, wallet balance changes and repeated failed logins will show here.</p>'}</div>
      </section>
      <section class="panel pad">
        <div class="panel-title"><h3>Admin action log</h3><span class="badge">${fmtInt(log.length)}</span></div>
        <div class="feed">${logHtml || '<p class="small muted">No admin actions logged yet.</p>'}</div>
      </section>
    </div>`;
  }

  /* ================================================================== */
  /* SETTINGS                                                            */
  /* ================================================================== */
  function keyField(id, name, label, masked, hint) {
    return `<div class="field">
      <label for="${id}">${esc(label)}</label>
      <input class="input mono" id="${id}" name="${name}" type="password" autocomplete="off" spellcheck="false" placeholder="${masked ? 'Saved: ' + esc(masked) + ' — leave blank to keep' : 'Not set'}">
      <span class="hint">${esc(hint)}</span>
    </div>`;
  }
  function renderSettings() {
    const s = A.data.settings || {};
    const pay = s.paymentProviders || {};
    return `
    <div class="page-title-row">
      <div><span class="kicker">Owner settings</span><h1>Settings</h1><p>Support details, service keys and your admin password. The admin email is fixed and cannot be changed here.</p></div>
      <button type="button" class="btn btn-soft btn-sm" data-action="reload-tab">${ico('refresh', 16)} Refresh</button>
    </div>
    <div class="settings-stack">

      <section class="panel settings-section">
        <div class="panel-title"><h3>Support &amp; WhatsApp</h3><span class="badge">Shown in the shop</span></div>
        <p class="sec-note">The support email appears in the shop footer and Support page. The WhatsApp number is the only WhatsApp number shown anywhere. Leave it blank and the floating WhatsApp button opens the Support page instead.</p>
        <form id="settings-support-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          <div class="form-grid">
            <div class="field"><label for="set-support-email">Customer support email</label><input class="input" id="set-support-email" name="supportEmail" type="email" autocomplete="off" value="${esc(s.supportEmail || '')}" required></div>
            <div class="field"><label for="set-support-phone">WhatsApp number (optional)</label><input class="input" id="set-support-phone" name="supportPhone" type="tel" autocomplete="off" placeholder="+234 801 234 5678" value="${esc(s.supportPhone || '')}"><span class="hint">Nigerian number. Accepts 0801…, 801… or 234801…. Leave blank to show no number.</span></div>
          </div>
          <div><button type="submit" class="btn">Save support settings</button></div>
        </form>
      </section>

      <section class="panel settings-section">
        <div class="panel-title"><h3>VTpass keys</h3><div class="row wrap" style="gap:6px">
          <span class="badge ${s.vtpassConfigured ? 'ok' : 'warn'}">${s.vtpassConfigured ? 'VTpass connected' : 'VTpass incomplete'}</span>
          ${s.vtpassFromEnv ? '<span class="badge info">Server environment keys active</span>' : ''}
          ${s.vtpassSavedInDb ? '<span class="badge">Saved in database</span>' : ''}
        </div></div>
        <p class="sec-note">Keys are stored on the server only and shown masked. Leave a key field blank to keep the current key. ${s.vtpassFromEnv ? 'Server environment keys take priority over keys saved here; keys saved here are used only when the server keys are empty.' : 'Pay and requery use the API key + secret key; variations use the API key + public key.'}</p>
        <div class="row wrap mb-2" style="gap:6px">
          <span class="mask-note">API key: ${esc(s.vtpassApiKey || 'not set')}</span>
          <span class="mask-note">Secret key: ${esc(s.vtpassSecretKey || 'not set')}</span>
          <span class="mask-note">Public key: ${esc(s.vtpassPublicKey || 'not set')}</span>
        </div>
        <form id="settings-vtpass-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          <div class="form-grid">
            ${keyField('set-vtpass-api', 'vtpassApiKey', 'API key', s.vtpassApiKey, 'Sent as the api-key header.')}
            ${keyField('set-vtpass-secret', 'vtpassSecretKey', 'Secret key', s.vtpassSecretKey, 'Used for pay and requery (secret-key header).')}
            ${keyField('set-vtpass-public', 'vtpassPublicKey', 'Public key', s.vtpassPublicKey, 'Used for GET variations (public-key header).')}
            <div class="field"><label for="set-vtpass-base">Base URL</label><input class="input mono" id="set-vtpass-base" name="vtpassBaseUrl" type="url" value="${esc(s.vtpassBaseUrl || '')}" required><span class="hint">Sandbox: https://sandbox.vtpass.com/api · Live: https://vtpass.com/api</span></div>
          </div>
          ${s.vtpassSavedInDb ? '<label class="row small" style="gap:8px;cursor:pointer"><input type="checkbox" name="clearVtpassKeys" value="1"> Remove the VTpass keys saved in the database (server environment keys, if any, stay active)</label>' : ''}
          <div><button type="submit" class="btn">Save VTpass settings</button></div>
        </form>
      </section>

      <section class="panel settings-section">
        <div class="panel-title"><h3>Prestmit keys</h3><span class="badge ${s.prestmitConfigured ? 'info' : 'warn'}">${s.prestmitConfigured ? 'Keys saved' : 'Not connected'}</span></div>
        <p class="sec-note">Prestmit automatic code-sale verification is not connected yet. Keys are stored on the server for when it is switched on; until then every gift-card code and photo sale stays pending for your decision in Gift Cards.</p>
        <div class="row wrap mb-2" style="gap:6px">
          <span class="mask-note">API key: ${esc(s.prestoApiKey || 'not set')}</span>
          <span class="mask-note">Secret key: ${esc(s.prestoSecretKey || 'not set')}</span>
        </div>
        <form id="settings-presto-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          <div class="form-grid">
            ${keyField('set-presto-api', 'prestoApiKey', 'Prestmit API key', s.prestoApiKey, 'Stored on the server; never shown in full.')}
            ${keyField('set-presto-secret', 'prestoSecretKey', 'Prestmit secret key', s.prestoSecretKey, 'Stored on the server; never shown in full.')}
          </div>
          ${s.prestmitSavedInDb ? '<label class="row small" style="gap:8px;cursor:pointer"><input type="checkbox" name="clearPrestoKeys" value="1"> Remove the Prestmit keys saved in the database</label>' : ''}
          <div><button type="submit" class="btn">Save Prestmit settings</button></div>
        </form>
      </section>

      <section class="panel settings-section">
        <div class="panel-title"><h3>Change admin password</h3><span class="badge">Admin email is fixed</span></div>
        <p class="sec-note">The admin email ${esc((A.me.owner && A.me.owner.email) || '')} cannot be changed. Changing the password logs out every other admin session.</p>
        <form id="password-form" class="stack" novalidate>
          <div class="form-error alert-box danger hidden" role="alert"></div>
          <div class="form-grid">
            <div class="field span-2"><label for="pw-current">Current admin password</label><input class="input" id="pw-current" name="currentPassword" type="password" autocomplete="current-password" required></div>
            <div class="field"><label for="pw-new">New admin password</label><input class="input" id="pw-new" name="newPassword" type="password" autocomplete="new-password" placeholder="At least 8 characters" required></div>
            <div class="field"><label for="pw-confirm">Repeat new password</label><input class="input" id="pw-confirm" name="confirmPassword" type="password" autocomplete="new-password" required></div>
          </div>
          <div><button type="submit" class="btn">Update admin password</button></div>
        </form>
      </section>

      <section class="panel flat settings-section">
        <div class="panel-title"><h3>Server connections</h3><span class="badge">Read only</span></div>
        <p class="sec-note">These switches come from the server environment, not this page. Add the named variable on the server (for example in Railway) to turn a service on.</p>
        <div class="service-grid">
          ${serviceItem('Paystack funding', pay.Paystack ? 'Connected — signed webhooks can credit wallets' : 'Not connected — set PAYSTACK_SECRET_KEY', !!pay.Paystack)}
          ${serviceItem('Flutterwave funding', pay.Flutterwave ? 'Connected — signed webhooks can credit wallets' : 'Not connected — set FLUTTERWAVE_WEBHOOK_HASH', !!pay.Flutterwave)}
          ${serviceItem('Monnify funding', pay.Monnify ? 'Connected — signed webhooks can credit wallets' : 'Not connected — set MONNIFY_SECRET_KEY', !!pay.Monnify)}
          ${serviceItem('Email (Resend)', s.emailConfigured ? 'Connected — pause codes can be emailed' : 'Not connected — set RESEND_API_KEY and MAIL_FROM', !!s.emailConfigured)}
          ${serviceItem('SMS (Termii)', s.smsConfigured ? 'Connected — new-device codes are sent by SMS' : 'Not connected — set TERMII_API_KEY and TERMII_SENDER_ID', !!s.smsConfigured)}
        </div>
        <p class="small muted mt-2">Webhook URLs: <span class="mono">/api/webhooks/paystack</span> · <span class="mono">/api/webhooks/flutterwave</span> · <span class="mono">/api/webhooks/monnify</span>. A wallet is credited only once, and only after the provider's signature is verified.</p>
      </section>

    </div>`;
  }

  /* ================================================================== */
  /* form handlers                                                       */
  /* ================================================================== */
  function sessionGone(err) {
    if (err && (err.status === 401 || err.status === 403)) {
      leaveToLogin('Your owner session ended or was replaced. Please log in again.');
      return true;
    }
    return false;
  }

  async function handleSetupSubmit(form) {
    const fd = new FormData(form);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    const password2 = String(fd.get('password2') || '');
    formError(form, '');
    if (!validEmail(email)) { formError(form, 'Enter a valid admin email address.'); return; }
    if (password.length < 8) { formError(form, 'Use an admin password of at least 8 characters.'); return; }
    if (password !== password2) { formError(form, 'The two passwords do not match.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Creating owner account…');
    try {
      const data = await api('/api/admin/setup', { method: 'POST', body: { email, password } });
      A.me = data.me || { role: 'owner' };
      A.adminConfigured = true;
      toast(data.message || 'Admin setup complete.', 'ok');
      enterConsole();
    } catch (err) {
      setBusy(btn, false);
      if (err.status === 409) { A.adminConfigured = true; A.auth.stage = 'login'; renderAuth(); toast(err.message, 'info', 5200); return; }
      formError(form, err.message);
    }
  }

  async function handleLoginSubmit(form) {
    const fd = new FormData(form);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    formError(form, '');
    if (!validEmail(email)) { formError(form, 'Enter your admin email address.'); return; }
    if (!password) { formError(form, 'Enter your admin password.'); return; }
    A.auth.email = email;
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Checking…');
    try {
      const data = await api('/api/admin/login', { method: 'POST', body: { email, password } });
      A.me = data.me || { role: 'owner' };
      A.auth = { stage: 'login', email: '', retryAt: 0, emailSent: false };
      toast(data.message || 'Welcome back, Sonitex.', 'ok');
      enterConsole();
    } catch (err) {
      if (err.status === 429 && err.data && err.data.needsOtp) {
        A.auth.stage = 'otp';
        A.auth.retryAt = Number(err.data.retryAt) || 0;
        A.auth.emailSent = !!err.data.emailSent;
        renderAuth();
        return;
      }
      if (err.status === 409 && /no admin email/i.test(err.message || '')) {
        A.adminConfigured = false;
        A.auth.stage = 'setup';
        renderAuth();
        formError(document.getElementById('setup-form'), err.message);
        return;
      }
      setBusy(btn, false);
      formError(form, err.message);
    }
  }

  async function handleOtpSubmit(form) {
    const code = String(new FormData(form).get('code') || '').trim();
    formError(form, '');
    if (!/^\d{6}$/.test(code)) { formError(form, 'Enter the 6-digit verification code.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Verifying…');
    try {
      const data = await api('/api/admin/login/verify', { method: 'POST', body: { code } });
      A.me = data.me || { role: 'owner' };
      A.auth = { stage: 'login', email: '', retryAt: 0, emailSent: false };
      toast(data.message || 'Admin verified.', 'ok');
      enterConsole();
    } catch (err) {
      setBusy(btn, false);
      if (/pause has ended/i.test(err.message || '')) {
        A.auth.stage = 'login';
        renderAuth();
        toast(err.message, 'info', 5200);
        return;
      }
      formError(form, err.message);
    }
  }

  async function handleRateSubmit(form) {
    const brand = form.dataset.brand;
    const country = form.dataset.country;
    const raw = String(new FormData(form).get('prestitRate') || '').trim();
    const prestitRate = Number(raw);
    formError(form, '');
    if (!raw || !Number.isInteger(prestitRate) || prestitRate < 1 || prestitRate > 1000000) {
      formError(form, 'Enter a whole Prestmit rate above 0.');
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Saving…');
    try {
      const data = await api('/api/admin/giftcard-rates', { method: 'POST', body: { brand, country, prestitRate } });
      closeModal();
      toast(data.message || 'Rate updated.', 'ok');
      if (data.rates) A.data.rates = { rates: data.rates, spread: data.spread };
      await refreshCurrent();
    } catch (err) {
      setBusy(btn, false);
      if (sessionGone(err)) { closeModal(); return; }
      formError(form, err.message);
    }
  }

  async function handleSpreadSubmit(form) {
    const raw = String(new FormData(form).get('spread') || '').trim();
    const spread = Number(raw);
    const errBox = document.getElementById('spread-error');
    const showErr = (msg) => { if (errBox) { errBox.textContent = msg; errBox.classList.remove('hidden'); } else toast(msg, 'err'); };
    if (errBox) { errBox.textContent = ''; errBox.classList.add('hidden'); }
    if (raw === '' || !Number.isInteger(spread) || spread < 0 || spread > 100) { showErr('Spread must be a whole number from 0 to 100.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Saving…');
    try {
      const data = await api('/api/admin/settings', { method: 'POST', body: { spread } });
      toast(data.message || 'Spread saved.', 'ok');
      await refreshCurrent();
    } catch (err) {
      setBusy(btn, false);
      if (sessionGone(err)) return;
      showErr(err.message);
      toast(err.message, 'err', 6000);
    }
  }

  async function handlePriceSubmit(form) {
    const id = form.dataset.id;
    const raw = String(new FormData(form).get('priceNaira') || '').trim();
    const priceNaira = Number(raw);
    if (raw === '' || !Number.isInteger(priceNaira) || priceNaira < 1 || priceNaira > 10000000) {
      toast('Enter a whole price from ₦1 to ₦10,000,000.', 'err', 5000);
      const input = form.querySelector('input[name="priceNaira"]');
      if (input) input.focus();
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Saving…');
    try {
      const data = await api('/api/admin/products', { method: 'POST', body: { id, priceNaira } });
      toast(data.message || 'Product price updated.', 'ok');
      await refreshCurrent();
    } catch (err) {
      setBusy(btn, false);
      if (sessionGone(err)) return;
      toast(err.message, 'err', 6000);
    }
  }

  async function handleSupportSubmit(form) {
    const fd = new FormData(form);
    const supportEmail = String(fd.get('supportEmail') || '').trim();
    const supportPhone = String(fd.get('supportPhone') || '').trim();
    formError(form, '');
    if (!validEmail(supportEmail)) { formError(form, 'Enter a valid support email address.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Saving…');
    try {
      const data = await api('/api/admin/settings', { method: 'POST', body: { supportEmail, supportPhone } });
      toast(data.message || 'Settings saved.', 'ok');
      if (data.settings) A.data.settings = data.settings;
      await refreshCurrent();
    } catch (err) {
      setBusy(btn, false);
      if (sessionGone(err)) return;
      formError(form, err.message);
    }
  }

  async function handleVtpassSubmit(form) {
    const fd = new FormData(form);
    const body = { vtpassBaseUrl: String(fd.get('vtpassBaseUrl') || '').trim() };
    for (const k of ['vtpassApiKey', 'vtpassSecretKey', 'vtpassPublicKey']) {
      const v = String(fd.get(k) || '').trim();
      if (v) body[k] = v;
    }
    const clear = form.querySelector('input[name="clearVtpassKeys"]');
    if (clear && clear.checked) body.clearVtpassKeys = true;
    formError(form, '');
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Saving…');
    try {
      const data = await api('/api/admin/settings', { method: 'POST', body });
      toast(data.message || 'Settings saved.', 'ok');
      if (data.settings) A.data.settings = data.settings;
      await refreshCurrent();
    } catch (err) {
      setBusy(btn, false);
      if (sessionGone(err)) return;
      formError(form, err.message);
    }
  }

  async function handlePrestoSubmit(form) {
    const fd = new FormData(form);
    const body = {};
    for (const k of ['prestoApiKey', 'prestoSecretKey']) {
      const v = String(fd.get(k) || '').trim();
      if (v) body[k] = v;
    }
    const clear = form.querySelector('input[name="clearPrestoKeys"]');
    if (clear && clear.checked) body.clearPrestoKeys = true;
    formError(form, '');
    if (!Object.keys(body).length) { formError(form, 'Enter a Prestmit key to save, or tick the box to remove saved keys.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Saving…');
    try {
      const data = await api('/api/admin/settings', { method: 'POST', body });
      toast(data.message || 'Settings saved.', 'ok');
      if (data.settings) A.data.settings = data.settings;
      await refreshCurrent();
    } catch (err) {
      setBusy(btn, false);
      if (sessionGone(err)) return;
      formError(form, err.message);
    }
  }

  async function handlePasswordSubmit(form) {
    const fd = new FormData(form);
    const currentPassword = String(fd.get('currentPassword') || '');
    const newPassword = String(fd.get('newPassword') || '');
    const confirmPassword = String(fd.get('confirmPassword') || '');
    formError(form, '');
    if (!currentPassword) { formError(form, 'Enter your current admin password.'); return; }
    if (newPassword.length < 8) { formError(form, 'Use a new admin password of at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { formError(form, 'The two new passwords do not match.'); return; }
    const btn = form.querySelector('button[type="submit"]');
    setBusy(btn, true, 'Updating…');
    try {
      const data = await api('/api/admin/password', { method: 'POST', body: { currentPassword, newPassword } });
      form.reset();
      setBusy(btn, false);
      toast(data.message || 'Admin password updated.', 'ok', 6000);
    } catch (err) {
      setBusy(btn, false);
      if (sessionGone(err)) return;
      formError(form, err.message);
    }
  }

  async function doLogout() {
    try { await api('/api/logout', { method: 'POST', body: {} }); } catch (e) { /* ignore */ }
    leaveToLogin('You have been logged out.');
  }

  /* ================================================================== */
  /* events                                                              */
  /* ================================================================== */
  document.addEventListener('click', (e) => {
    const backdrop = e.target.closest ? e.target.closest('[data-modal-backdrop]') : null;
    if (backdrop && e.target === backdrop) { closeModal(); return; }
    const tabBtn = e.target.closest ? e.target.closest('[data-admin-tab]') : null;
    if (tabBtn) {
      e.preventDefault();
      closeModal();
      openTab(tabBtn.dataset.adminTab, { scrollTop: true });
      return;
    }
    const el = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    const action = el.dataset.action;
    const val = el.dataset.value;

    if (action === 'close-modal') { closeModal(); return; }
    if (action === 'confirm-yes') {
      const cb = A.confirm;
      closeModal();
      if (cb) cb();
      return;
    }
    if (action === 'copy') { copyText(el.dataset.copy); return; }
    if (action === 'reload-tab') { reloadCurrent(); return; }
    if (action === 'admin-logout') { doLogout(); return; }
    if (action === 'auth-back-login') { A.auth.stage = 'login'; renderAuth(); return; }
    if (action === 'view-photo') { openPhotoModal(el.dataset.src, el.dataset.title); return; }

    if (action === 'gc-filter') { A.filters.gc = val || 'pending'; renderTab(); return; }
    if (action === 'orders-filter') { A.filters.orders = val || 'all'; renderTab(); return; }
    if (action === 'funding-filter') { A.filters.funding = val || 'all'; renderTab(); return; }
    if (action === 'withdraw-filter') { A.filters.withdrawals = val || 'all'; renderTab(); return; }

    if (action === 'gc-confirm') {
      const id = el.dataset.id;
      confirmModal({
        title: `Confirm gift card trade #${id}?`,
        text: 'Only confirm after you have checked the card. The customer’s payout is credited to their wallet once and this cannot be undone.',
        confirmLabel: 'Confirm & credit wallet',
        onConfirm: () => runMutation({ path: `/api/admin/giftcards/${id}/decision`, body: { decision: 'confirm' }, ok: 'Gift card trade confirmed.' }),
      });
      return;
    }
    if (action === 'gc-reject') {
      const id = el.dataset.id;
      confirmModal({
        title: `Reject gift card trade #${id}?`,
        text: 'The customer is not paid. A card code that was rejected stays used and cannot be sold again.',
        confirmLabel: 'Reject trade',
        danger: true,
        onConfirm: () => runMutation({ path: `/api/admin/giftcards/${id}/decision`, body: { decision: 'reject' }, ok: 'Gift card trade rejected.' }),
      });
      return;
    }
    if (action === 'edit-rate') {
      openRateModal(el.dataset.brand, el.dataset.country, el.dataset.rate === '' ? null : Number(el.dataset.rate));
      return;
    }
    if (action === 'reset-price') {
      const id = el.dataset.id;
      const base = Number(el.dataset.base);
      confirmModal({
        title: 'Reset price to default?',
        text: `${el.dataset.label || 'This product'} will go back to ${naira(base)}.`,
        confirmLabel: 'Reset price',
        onConfirm: () => runMutation({ path: '/api/admin/products', body: { id, priceNaira: base }, ok: 'Price reset to the default.' }),
      });
      return;
    }
    if (action === 'order-requery') {
      const id = el.dataset.id;
      runMutation({ btn: el, busy: 'Requerying…', path: `/api/admin/transactions/${id}/requery`, body: {}, ok: 'Requery complete.' });
      return;
    }
    if (action === 'order-deliver') {
      const id = el.dataset.id;
      confirmModal({
        title: `Mark order #${id} as delivered?`,
        text: 'Only do this after you have confirmed the service was delivered outside VTpass. Marking delivered does not charge or refund the customer again.',
        confirmLabel: 'Mark delivered',
        onConfirm: () => runMutation({ path: `/api/admin/transactions/${id}/decision`, body: { status: 'delivered' }, ok: 'Order marked delivered.' }),
      });
      return;
    }
    if (action === 'order-fail') {
      const id = el.dataset.id;
      confirmModal({
        title: `Mark order #${id} as failed?`,
        text: 'The customer’s wallet is refunded automatically, once. Only do this if the order cannot be delivered.',
        confirmLabel: 'Mark failed & refund',
        danger: true,
        onConfirm: () => runMutation({ path: `/api/admin/transactions/${id}/decision`, body: { status: 'failed' }, ok: 'Order marked failed.' }),
      });
      return;
    }
    if (action === 'withdraw-paid') {
      const id = el.dataset.id;
      const amount = Number(el.dataset.amount || 0);
      confirmModal({
        title: `Mark withdrawal #${id} as paid?`,
        text: `Confirm you have sent ${naira(amount)} to the customer’s bank account. This is final.`,
        confirmLabel: 'Mark paid',
        onConfirm: () => runMutation({ path: `/api/admin/withdrawals/${id}/decision`, body: { decision: 'paid' }, ok: 'Withdrawal marked as paid.' }),
      });
      return;
    }
    if (action === 'withdraw-reject') {
      const id = el.dataset.id;
      const amount = Number(el.dataset.amount || 0);
      confirmModal({
        title: `Reject withdrawal #${id}?`,
        text: `${naira(amount)} is returned to the customer’s wallet immediately and a refund record is added to their history.`,
        confirmLabel: 'Reject & refund',
        danger: true,
        onConfirm: () => runMutation({ path: `/api/admin/withdrawals/${id}/decision`, body: { decision: 'rejected' }, ok: 'Withdrawal rejected and refunded.' }),
      });
      return;
    }
  });

  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (!f || f.tagName !== 'FORM') return;
    if (f.id === 'setup-form') { e.preventDefault(); handleSetupSubmit(f); return; }
    if (f.id === 'admin-login-form') { e.preventDefault(); handleLoginSubmit(f); return; }
    if (f.id === 'admin-otp-form') { e.preventDefault(); handleOtpSubmit(f); return; }
    if (f.id === 'rate-modal-form') { e.preventDefault(); handleRateSubmit(f); return; }
    if (f.id === 'spread-form') { e.preventDefault(); handleSpreadSubmit(f); return; }
    if (f.id === 'settings-support-form') { e.preventDefault(); handleSupportSubmit(f); return; }
    if (f.id === 'settings-vtpass-form') { e.preventDefault(); handleVtpassSubmit(f); return; }
    if (f.id === 'settings-presto-form') { e.preventDefault(); handlePrestoSubmit(f); return; }
    if (f.id === 'password-form') { e.preventDefault(); handlePasswordSubmit(f); return; }
    if (f.matches && f.matches('[data-price-form]')) { e.preventDefault(); handlePriceSubmit(f); return; }
  });

  // <details> toggle does not bubble; capture it so open price groups survive re-renders.
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d && d.matches && d.matches('details[data-price-group]')) {
      A.priceOpen[d.dataset.priceGroup] = !!d.open;
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const root = document.getElementById('admin-modal-root');
      if (root && root.innerHTML.trim()) closeModal();
    }
  });

  window.addEventListener('hashchange', () => {
    if (A.view !== 'console') return;
    const tab = String(window.location.hash || '').replace(/^#\/?/, '');
    if (tab && tab !== A.tab && TABS.some((t) => t.id === tab)) openTab(tab, { scrollTop: true });
  });

  /* ================================================================== */
  /* boot                                                                */
  /* ================================================================== */
  async function init() {
    const view = document.getElementById('admin-view');
    try {
      const boot = await api('/api/bootstrap');
      A.boot = boot;
      A.adminConfigured = !!boot.adminConfigured;
      A.me = boot.me || { role: null };
    } catch (err) {
      if (view) {
        view.innerHTML = `<div class="admin-auth"><div class="panel pad admin-auth-card"><span class="auth-lock">${ico('alert', 25)}</span><h1>Console unavailable</h1><p>${esc(err.message || 'Could not reach the server.')}</p><div class="form-actions"><button type="button" class="btn btn-sun btn-block" data-action="reload-tab">Try again</button></div></div></div>`;
        renderTopActions();
      }
      return;
    }
    if (A.me.role === 'owner') {
      enterConsole();
    } else if (!A.adminConfigured) {
      A.auth = { stage: 'setup', email: '', retryAt: 0, emailSent: false };
      renderAuth();
    } else {
      A.auth = { stage: 'login', email: '', retryAt: 0, emailSent: false };
      renderAuth();
    }
  }

  init();
})();
