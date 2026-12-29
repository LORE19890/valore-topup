/* Valore Top Up — Owner admin console.
   Plain HTML + vanilla JS. No framework, no build step.
   Loaded by /admin.html (which links /style.css and /js/admin.js). */

(function () {
  'use strict';

  /* ---------------------------------------------------------------- */
  /* small helpers                                                   */
  /* ---------------------------------------------------------------- */

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function esc(v) {
    var s = (v === null || v === undefined) ? '' : String(v);
    return s.replace(/[&<>"']/g, function (c) {
      return ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c];
    });
  }

  function toast(msg, kind) {
    var wrap = $('#toast-wrap');
    if (!wrap) return;
    var d = document.createElement('div');
    d.className = 'toast ' + (kind === 'ok' ? 'ok' : (kind === 'err' ? 'err' : 'info'));
    d.textContent = msg;
    wrap.appendChild(d);
    window.setTimeout(function () {
      if (d.parentNode) d.parentNode.removeChild(d);
    }, 3400);
  }

  function fmtDate(ts) {
    if (ts === null || ts === undefined || !isFinite(Number(ts))) return '—';
    var d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '—';
    var p = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function fmtDay(ts) {
    if (ts === null || ts === undefined || !isFinite(Number(ts))) return '—';
    var d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '—';
    var p = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function money(n) {
    n = Math.round(Number(n) || 0);
    return '₦' + n.toLocaleString('en-NG');
  }

  function idSafe(s) {
    return String(s).replace(/[^A-Za-z0-9]/g, '');
  }

  function isEmailStr(s) {
    return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
  }

  /* ---------------------------------------------------------------- */
  /* API                                                             */
  /* ---------------------------------------------------------------- */

  function ApiError(message, status, payload) {
    this.message = message;
    this.status = status;
    this.payload = payload;
  }
  ApiError.prototype.name = 'ApiError';

  async function api(method, path, body) {
    var opts = { method: method || 'GET', credentials: 'same-origin' };
    if (body !== undefined && body !== null) {
      opts.headers = { 'content-type': 'application/json' };
      opts.body = JSON.stringify(body);
    }
    var res = await fetch(path, opts);
    var data = null;
    try { data = await res.json(); } catch (e) { /* non-JSON body */ }
    if (!res.ok) {
      throw new ApiError((data && data.error) ? data.error : ('Request failed (status ' + res.status + ')'), res.status, data);
    }
    return data;
  }

  /* ---------------------------------------------------------------- */
  /* state, tabs, view registry                                      */
  /* ---------------------------------------------------------------- */

  var S = { tab: 'overview', owner: null };

  var TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'giftcards', label: 'Gift Cards' },
    { id: 'rates', label: 'Rates' },
    { id: 'products', label: 'Products' },
    { id: 'keys', label: 'Keys' },
    { id: 'withdrawals', label: 'Withdrawals' },
    { id: 'funding', label: 'Funding' },
    { id: 'orders', label: 'Orders' },
    { id: 'log', label: 'Log' },
    { id: 'alerts', label: 'Alerts' },
    { id: 'settings', label: 'Settings' },
    { id: 'password', label: 'Password' }
  ];

  var PURCHASE_TYPES = ['data', 'airtime', 'electricity', 'cable'];

  var TYPE_LABELS = {
    data: 'Data order',
    airtime: 'Airtime',
    electricity: 'Electricity',
    cable: 'Cable',
    giftcard: 'Gift card',
    funding: 'Funding',
    promo: 'Promo',
    adjustment: 'Adjustment'
  };

  var VIEWS = {
    overview: vOverview,
    giftcards: vGiftcards,
    rates: vRates,
    products: vProducts,
    keys: vKeys,
    withdrawals: vWithdrawals,
    funding: vFunding,
    orders: vOrders,
    log: vLog,
    alerts: vAlerts,
    settings: vSettings,
    password: vPassword
  };

  /* ---------------------------------------------------------------- */
  /* boot / routing                                                  */
  /* ---------------------------------------------------------------- */

  function init() {
    renderTabs();
    bootstrap();
  }

  function renderTabs() {
    var nav = $('#tabs');
    if (!nav) return;
    var html = [];
    TABS.forEach(function (t) {
      var attrs = ' data-tab="' + esc(t.id) + '"';
      if (S.tab === t.id) attrs += ' aria-current="page"';
      html.push('<button class="tab-btn' + attrs + '>' + esc(t.label) + '</button>');
    });
    nav.innerHTML = html.join('');
  }

  async function bootstrap() {
    var boot;
    try {
      boot = await api('GET', '/api/bootstrap');
    } catch (e) {
      showFatal(e);
      return;
    }
    var me = (boot && boot.me) || {};
    if (me.role === 'owner') {
      S.owner = me.owner || { name: 'Sonitex' };
      renderAuthArea();
      startConsole();
      return;
    }
    if (me.role === 'customer') {
      renderCustomerNotice();
      return;
    }
    // Not signed in: is there an admin account yet (setup) or a login?
    var exists = await adminExists();
    if (!exists) renderSetup();
    else renderLogin();
  }

  // Probe the login endpoint with an empty email: 409 means "no admin
  // email is set yet" (setup needed), anything else means the admin
  // exists (the email will not match, which is fine for a probe).
  async function adminExists() {
    try {
      await api('POST', '/api/admin/login', { email: '', password: '' });
      return true;
    } catch (e) {
      return e.status !== 409;
    }
  }

  function startConsole() {
    if (!S.tab) S.tab = 'overview';
    renderAuthArea();
    showTab(S.tab);
  }

  async function showTab(tab) {
    if (tab !== S.tab) S.tab = tab;
    renderTabs();
    var el = $('#view');
    if (!el) return;
    el.innerHTML = '<div class="card"><p class="muted">Loading…</p></div>';
    var fn = VIEWS[tab] || VIEWS.overview;
    try {
      await fn(el);
    } catch (e) {
      var msg = (e && e.message) ? e.message : String(e);
      el.innerHTML = '<div class="card"><div class="alert alert-error">' + esc(msg) + '</div></div>';
      toast(msg, 'err');
    }
  }

  function showFatal(e) {
    var el = $('#view');
    if (!el) return;
    var msg = (e && e.message) ? e.message : String(e);
    el.innerHTML = '<div class="card"><div class="alert alert-error">' + esc(msg) + '</div></div>';
    toast(msg, 'err');
  }

  /* ---------------------------------------------------------------- */
  /* auth area / sign out                                           */
  /* ---------------------------------------------------------------- */

  function renderAuthArea() {
    var el = $('#auth-area');
    if (!el) return;
    if (S.owner) {
      var name = S.owner.name || 'Sonitex';
      el.innerHTML =
        '<span class="muted small">Signed in as ' + esc(name) + '</span>' +
        ' <button class="btn btn-sm btn-ghost" type="button" id="admin-signout">Sign out</button>';
      var b = $('#admin-signout');
      if (b) b.addEventListener('click', function () { signOut(); });
    } else {
      el.innerHTML = '';
    }
  }

  async function signOut() {
    try { await api('POST', '/api/logout', {}); } catch (e) { /* ignore */ }
    S.owner = null;
    S.tab = 'overview';
    renderAuthArea();
    var exists = await adminExists();
    if (!exists) renderSetup();
    else renderLogin();
  }

  function renderCustomerNotice() {
    var el = $('#view');
    el.innerHTML =
      '<div class="card login-wrap" style="max-width:560px;margin:40px auto">' +
      '<div class="tiny gold-text">Owner console</div>' +
      '<h1 class="mt-1">Customer session</h1>' +
      '<p class="muted mt-1">You are signed in as a customer. The owner admin console needs the owner account.</p>' +
      '<button class="btn mt-3" type="button" id="cust-signout">Sign out</button>' +
      '</div>';
    var b = $('#cust-signout');
    if (b) b.addEventListener('click', function () { signOut(); });
  }

  /* ---------------------------------------------------------------- */
  /* admin auth screens: setup, login, paused login, wrong email     */
  /* ---------------------------------------------------------------- */

  function renderSetup() {
    var el = $('#view');
    el.innerHTML =
      '<div class="login-wrap" style="max-width:560px;margin:40px auto">' +
      '<div class="card">' +
      '<div class="tiny gold-text">First-time setup</div>' +
      '<h1 class="mt-1">Create the owner account</h1>' +
      '<p class="muted mt-1">This is the shop owner (admin) account. It is created once; the admin email can never change.</p>' +
      '<div id="setup-error" class="alert alert-error mt-2" style="display:none"></div>' +
      '<form id="setup-form" class="form-grid mt-2" novalidate>' +
      '<div class="field span2"><label for="setup-email">Owner email address</label><input id="setup-email" class="input" type="email" autocomplete="email" placeholder="owner@example.com"></div>' +
      '<div class="field span2"><label for="setup-password">Admin password</label><input id="setup-password" class="input" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>' +
      '<div class="span2"><button class="btn btn-lg btn-block" type="submit">Create owner account</button></div>' +
      '</form>' +
      '</div>' +
      '</div>';
    bindSetupForm();
  }

  function bindSetupForm() {
    var form = $('#setup-form');
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = $('#setup-error');
      errEl.style.display = 'none';
      var email = String($('#setup-email').value || '').trim();
      var password = String($('#setup-password').value || '');
      if (!isEmailStr(email)) { showSetupError('Enter a valid admin email address.'); return; }
      if (password.length < 8) { showSetupError('Use an admin password of at least 8 characters.'); return; }
      try {
        var res = await api('POST', '/api/admin/setup', { email: email, password: password });
        S.owner = (res && res.me && res.me.owner) || { name: 'Sonitex' };
        toast('Owner account created.', 'ok');
        S.tab = 'overview';
        renderAuthArea();
        startConsole();
      } catch (err) {
        showSetupError(err.message);
      }
    });
  }

  function showSetupError(msg) {
    var el = $('#setup-error');
    el.textContent = msg;
    el.style.display = 'block';
  }

  function renderLogin() {
    var el = $('#view');
    el.innerHTML =
      '<div class="login-wrap" style="max-width:520px;margin:40px auto">' +
      '<div class="card">' +
      '<div class="tiny gold-text">Owner console</div>' +
      '<h1 class="mt-1">Admin sign in</h1>' +
      '<p class="muted mt-1">Email only. The admin email and password are the only way in.</p>' +
      '<div id="admin-login-error" class="alert alert-error mt-2" style="display:none"></div>' +
      '<form id="admin-login-form" class="stack mt-2" novalidate>' +
      '<div class="field"><label for="admin-email">Admin email</label><input id="admin-email" class="input" type="email" autocomplete="email" placeholder="owner@example.com"></div>' +
      '<div class="field"><label for="admin-password">Admin password</label><input id="admin-password" class="input" type="password" autocomplete="current-password" placeholder="Your admin password"></div>' +
      '<div class="span2"><button class="btn btn-lg btn-block" type="submit">Sign in</button></div>' +
      '</form>' +
      '</div>' +
      '</div>';
    bindLoginForm();
  }

  function bindLoginForm() {
    var form = $('#admin-login-form');
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = $('#admin-login-error');
      errEl.style.display = 'none';
      var email = String($('#admin-email').value || '').trim();
      var password = String($('#admin-password').value || '');
      if (!isEmailStr(email)) { showLoginError('Enter a valid admin email address.'); return; }
      if (!password) { showLoginError('Enter the admin password.'); return; }
      try {
        var res = await api('POST', '/api/admin/login', { email: email, password: password });
        S.owner = (res && res.me && res.me.owner) || { name: 'Sonitex' };
        toast('Signed in as the owner.', 'ok');
        S.tab = 'overview';
        renderAuthArea();
        startConsole();
      } catch (err) {
        if (err && err.message === 'That is not the admin email.') {
          // Show exactly that message and nothing else.
          renderNotAdminEmail();
          return;
        }
        if (err && err.status === 429) {
          // The login is paused: a verification code was sent to the email.
          renderPausedLogin();
          return;
        }
        showLoginError(err.message);
      }
    });
  }

  function showLoginError(msg) {
    var el = $('#admin-login-error');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
  }

  function renderNotAdminEmail() {
    var el = $('#view');
    el.innerHTML =
      '<div class="card login-wrap" style="max-width:520px;margin:40px auto">' +
      '<div class="tiny gold-text">Owner console</div>' +
      '<h2>Admin sign in</h2>' +
      '<p class="muted">That is not the admin email.</p>' +
      '</div>';
  }

  function renderPausedLogin() {
    var el = $('#view');
    el.innerHTML =
      '<div class="card login-wrap" style="max-width:520px;margin:40px auto">' +
      '<div class="tiny gold-text">Owner console</div>' +
      '<h2>Verification code needed</h2>' +
      '<p class="muted">Too many wrong admin passwords. A verification code was sent to your email.</p>' +
      '<p class="small muted">Enter the 6-digit code from the email. The code is never shown on screen.</p>' +
      '<form id="admin-otp-form" class="stack mt-2" novalidate>' +
      '<div class="field"><label for="admin-otp-code">Verification code</label><input id="admin-otp-code" class="input" type="text" inputmode="numeric" placeholder="6-digit code"></div>' +
      '<div class="span2"><button class="btn btn-block" type="submit">Verify code</button></div>' +
      '</form>' +
      '</div>';
    bindOtpForm();
  }

  function bindOtpForm() {
    var form = $('#admin-otp-form');
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var code = String($('#admin-otp-code').value || '').trim();
      if (!/^\d{6}$/.test(code)) { toast('Enter the 6-digit code from the email.', 'err'); return; }
      try {
        var res = await api('POST', '/api/admin/login/verify', { code: code });
        S.owner = (res && res.me && res.me.owner) || { name: 'Sonitex' };
        toast('Admin verified.', 'ok');
        S.tab = 'overview';
        renderAuthArea();
        startConsole();
      } catch (err) {
        toast((err && err.message) || 'Request failed.', 'err');
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* click delegation for in-page action buttons                     */
  /* ---------------------------------------------------------------- */

  document.addEventListener('click', async function (e) {
    var t = (e.target && e.target.closest) ? e.target.closest('[data-tab]') : null;
    if (t) {
      e.preventDefault();
      showTab(t.getAttribute('data-tab'));
      return;
    }
    var btn = (e.target && e.target.closest) ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    if (act === 'giftcard-decision') await doGiftCardDecision(btn);
    else if (act === 'withdrawal-decision') await doWithdrawalDecision(btn);
    else if (act === 'order-decision') await doOrderDecision(btn);
    else if (act === 'rate-save') await doRateSave(btn);
    else if (act === 'product-save') await doProductSave(btn);
  });

  async function doGiftCardDecision(btn) {
    var id = btn.getAttribute('data-id');
    var decision = btn.getAttribute('data-decision');
    if (decision === 'reject' && !window.confirm('Reject this gift card sale? The sale will be marked failed.')) return;
    try {
      await api('POST', '/api/admin/giftcards/' + id + '/decision', { decision: decision });
      toast('Gift card trade updated.', 'ok');
      await showTab(S.tab);
    } catch (err) {
      toast((err && err.message) || 'Request failed.', 'err');
    }
  }

  async function doWithdrawalDecision(btn) {
    var id = btn.getAttribute('data-id');
    var decision = btn.getAttribute('data-decision');
    if (decision === 'rejected' && !window.confirm('Reject this withdrawal? The amount will be refunded to the customer.')) return;
    try {
      await api('POST', '/api/admin/withdrawals/' + id + '/decision', { decision: decision });
      toast('Withdrawal updated.', 'ok');
      await showTab(S.tab);
    } catch (err) {
      toast((err && err.message) || 'Request failed.', 'err');
    }
  }

  async function doOrderDecision(btn) {
    var id = btn.getAttribute('data-id');
    var status = btn.getAttribute('data-status');
    if (status === 'failed' && !window.confirm('Mark this order as failed? The payment will be refunded to the customer.')) return;
    try {
      await api('POST', '/api/admin/transactions/' + id + '/decision', { status: status });
      toast('Order updated.', 'ok');
      await showTab(S.tab);
    } catch (err) {
      toast((err && err.message) || 'Request failed.', 'err');
    }
  }

  async function doRateSave(btn) {
    var brand = btn.getAttribute('data-brand');
    var country = btn.getAttribute('data-country');
    var inp = $(btn.getAttribute('data-input'));
    var v = Number(inp ? inp.value : NaN);
    if (!Number.isInteger(v) || v < 1) { toast('Enter a whole number above 0.', 'err'); return; }
    try {
      await api('POST', '/api/admin/giftcard-rates', { brand: brand, country: country, prestitRate: v });
      toast('Rate updated.', 'ok');
      await showTab(S.tab);
    } catch (err) {
      toast((err && err.message) || 'Request failed.', 'err');
    }
  }

  async function doProductSave(btn) {
    var id = btn.getAttribute('data-id');
    var inp = $(btn.getAttribute('data-input'));
    var v = Number(inp ? inp.value : NaN);
    if (!Number.isInteger(v) || v < 1) { toast('Enter a whole price above 0.', 'err'); return; }
    try {
      await api('POST', '/api/admin/products', { id: id, priceNaira: v });
      toast('Product price updated.', 'ok');
      await showTab(S.tab);
    } catch (err) {
      toast((err && err.message) || 'Request failed.', 'err');
    }
  }

  /* ---------------------------------------------------------------- */
  /* views                                                           */
  /* ---------------------------------------------------------------- */

  async function vOverview(root) {
    var res = await api('GET', '/api/admin/overview');
    var s = (res && res.stats) || {};
    var cards = [
      ['Customers', String(s.customers == null ? '—' : s.customers), (Number(s.customers) || 0) + ' registered'],
      ['Total wallet balance', money(s.totalBalanceNaira), 'across all customer wallets'],
      ['Orders pending', String(s.pendingOrders == null ? '—' : s.pendingOrders), 'top-up orders waiting for delivery'],
      ['Gift cards pending', String(s.pendingGiftCards == null ? '—' : s.pendingGiftCards), 'sales waiting for your decision'],
      ['Withdrawals pending', String(s.pendingWithdrawals == null ? '—' : s.pendingWithdrawals), 'requests waiting to be paid'],
      ['Fundings pending', String(s.pendingFundings == null ? '—' : s.pendingFundings), 'wallet fundings awaiting provider confirmation'],
      ['Total commission', money(s.totalCommissionNaira), 'on gift card trades'],
      ['Commission today', money(s.todayCommissionNaira), 'gift card trades created today']
    ];
    var html = '<div class="row between wrap"><div><h1>Overview</h1><p class="muted">Shop at a glance. Numbers refresh when you open a tab.</p></div></div>';
    html += '<div class="admin-stats mt-3">';
    cards.forEach(function (c) {
      html += '<div class="stat"><div class="k">' + esc(c[0]) + '</div><div class="v">' + esc(c[1]) + '</div><div class="s">' + esc(c[2]) + '</div></div>';
    });
    html += '</div>';
    root.innerHTML = html;
  }

  function giftCardCard(g) {
    var status = g.status || 'pending';
    var kind = (g.kind === 'photo') ? 'Photo' : 'Code';
    var cust = g.customer ? (g.customer.name || 'Unknown customer') : 'Unknown customer';
    var html = '<article class="item-card">';
    html += '<div class="row between wrap top">';
    html += '<div class="grow">';
    html += '<b>' + esc(g.brand) + ' · ' + esc(g.country) + '</b> ';
    html += '<span class="badge ' + esc(status) + '">' + esc(status) + '</span> ';
    html += '<span class="badge neutral">' + esc(kind) + '</span>';
    html += '<div class="small muted mt-1">Face value ' + esc(money(g.faceValue)) + ' · Quantity ' + esc(g.quantity) + ' · ' + esc(cust) + ' · ' + fmtDate(g.createdAt) + '.</div>';
    if (g.cardCode) { html += '<div class="small mt-1 mono">' + esc(g.cardCode) + '</div>'; }
    if (g.fileName) { html += '<div class="small muted mt-1">Photo: ' + esc(g.fileName) + '</div>'; }
    html += '</div>';
    html += '<div class="right">';
    html += '<div class="gold-text">' + esc(money(g.payoutNaira)) + '</div>';
    html += '<div class="small muted">Commission ' + esc(money(g.commissionNaira)) + '</div>';
    if (status === 'pending') {
      html += '<div class="row wrap mt-2">';
      html += '<button class="btn btn-ok btn-sm" type="button" data-act="giftcard-decision" data-id="' + esc(g.id) + '" data-decision="confirm">Confirm</button>';
      html += '<button class="btn btn-danger btn-sm" type="button" data-act="giftcard-decision" data-id="' + esc(g.id) + '" data-decision="reject">Reject</button>';
      html += '</div>';
    }
    html += '</div>';
    html += '</div>';
    html += '</article>';
    return html;
  }

  async function vGiftcards(root) {
    var res = await api('GET', '/api/admin/giftcards');
    var list = (res && res.giftCards) || [];
    // Total commission per day, computed from createdAt.
    var byDay = {};
    list.forEach(function (g) {
      var day = fmtDay(g.createdAt);
      byDay[day] = (byDay[day] || 0) + (Number(g.commissionNaira) || 0);
    });
    var days = Object.keys(byDay).sort();
    var html = '<div class="row between wrap"><div><h1>Gift Card Trades</h1><p class="muted">Every gift card sale. Pending trades can be confirmed or rejected.</p></div></div>';
    if (!list.length) {
      html += '<div class="empty mt-3"><b>No gift card trades yet</b><p class="small">Code and photo sales from customers will appear here.</p></div>';
    } else {
      html += '<div class="section-head mt-3"><div><h2>Trades</h2></div></div>';
      list.forEach(function (g) { html += giftCardCard(g); });
      html += '<div class="section-head mt-3"><div><h2>Total commission per day</h2></div></div>';
      html += '<div class="table-wrap"><table class="data"><thead><tr><th>Day</th><th>Total commission</th></tr></thead><tbody>';
      days.forEach(function (d) {
        html += '<tr><td class="nowrap">' + esc(d) + '</td><td class="nowrap">' + esc(money(byDay[d])) + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }
    root.innerHTML = html;
  }

  async function vRates(root) {
    var res = await api('GET', '/api/admin/giftcard-rates');
    var rates = (res && res.rates) || {};
    var brands = Object.keys(rates);
    var html = '<div class="row between wrap"><div><h1>Gift Card Rates</h1><p class="muted">Prestit (₦ per $1) for each brand and country. Customer rate is Prestit minus the spread.</p></div></div>';
    if (!brands.length) {
      html += '<div class="empty mt-3"><b>No rates found</b></div>';
      root.innerHTML = html;
      return;
    }
    brands.forEach(function (brand) {
      var countries = Object.keys(rates[brand]);
      html += '<div class="card flat mt-3"><div class="card-title"><h3>' + esc(brand) + '</h3></div>';
      html += '<div class="table-wrap"><table class="data"><thead><tr><th>Country</th><th>Prestit (₦/$1)</th><th>Customer (₦/$1)</th><th>Set new Prestit rate</th></tr></thead><tbody>';
      countries.forEach(function (c) {
        var entry = rates[brand][c] || {};
        var prestitVal = (entry.prestit === null || entry.prestit === undefined) ? '' : String(entry.prestit);
        var custVal = (entry.customer === null || entry.customer === undefined) ? '—' : String(entry.customer);
        var inputId = 'rate-' + idSafe(brand) + '-' + idSafe(c);
        html += '<tr>';
        html += '<td>' + esc(c) + '</td>';
        html += '<td class="nowrap">' + esc(prestatVal) + '</td>';
        html += '<td class="nowrap">' + esc(custVal) + '</td>';
        html += '<td><input class="input" type="number" id="' + esc(inputId) + '" value="' + esc(prestatVal) + '" min="1"></td>';
        html += '<td><button class="btn btn-sm btn-ok" type="button" data-act="rate-save" data-brand="' + esc(brand) + '" data-country="' + esc(c) + '" data-input="' + esc(inputId) + '">Set</button></td>';
        html += '</tr>';
      });
      html += '</tbody></table></div></div>';
    });
    root.innerHTML = html;
  }

  async function vProducts(root) {
    var res = await api('GET', '/api/admin/products');
    var products = (res && res.products) || [];
    var html = '<div class="row between wrap"><div><h1>Product Prices</h1><p class="muted">Data plans and cable packages can be re-priced. Airtime and electricity presets are fixed.</p></div></div>';
    html += '<div class="table-wrap"><table class="data"><thead><tr><th>Product</th><th>Current price</th><th>Edit price</th></tr></thead><tbody>';
    products.forEach(function (p) {
      var editable = (p.kind === 'data' || p.kind === 'cable');
      if (editable) {
        var inputId = 'price-' + idSafe(p.id);
        html += '<tr>';
        html += '<td>' + esc(p.label) + '</td>';
        html += '<td class="nowrap">' + esc(money(p.priceNaira)) + '</td>';
        html += '<td><input class="input" type="number" id="' + esc(inputId) + '" value="' + esc(p.priceNaira) + '" min="1"></td>';
        html += '<td><button class="btn btn-sm btn-ok" type="button" data-act="product-save" data-id="' + esc(p.id) + '" data-input="' + esc(inputId) + '">Set</button></td>';
        html += '</tr>';
      } else {
        html += '<tr>';
        html += '<td>' + esc(p.label) + '</td>';
        html += '<td class="nowrap">' + esc(money(p.priceNaira)) + '</td>';
        html += '<td><span class="muted">Fixed preset</span></td>';
        html += '</tr>';
      }
    });
    html += '</tbody></table></div>';
    root.innerHTML = html;
  }

  async function vKeys(root) {
    var res = await api('GET', '/api/admin/settings');
    var s = (res && res.settings) || {};
    var keys = [
      ['vtpassApiKey', 'VTpass API key'],
      ['vtpassSecretKey', 'VTpass secret key'],
      ['vtpassPublicKey', 'VTpass public key'],
      ['prestoApiKey', 'Prestit API key'],
      ['prestoSecretKey', 'Prestit secret key']
    ];
    var html = '<div class="row between wrap"><div><h1>API Keys</h1><p class="muted">Keys are stored on the server only. They are shown as masked and never in full.</p></div></div>';
    html += '<div class="card flat mt-3"><div class="card-title"><h3>Provider keys</h3></div>';
    html += '<form id="keys-form" class="form-grid mt-2" novalidate>';
    keys.forEach(function (k) {
      var shown = (s[k[0]] && String(s[k[0]]).length) ? '••••' : '—';
      html += '<div class="field span2"><label>' + esc(k[1]) + '</label>';
      html += '<div class="row wrap">';
      html += '<span class="muted small">' + esc(shown) + '</span>';
      html += '<input class="input" type="password" data-key="' + esc(k[0]) + '" placeholder="Leave blank to keep current" autocomplete="off"></div>';
      html += '</div>';
      html += '<span class="hint">Stored securely on the server. Never shown in full.</span>';
      html += '</div>';
    });
    html += '<div class="field span2"><label>VTpass base URL (e.g. https://sandbox.vtpass.com/api)</label>';
    html += '<input class="input" type="text" id="vtpass-base-url" value="' + esc(String(s.vtpassBaseUrl || 'https://vtpass.com/api')) + '"></div>';
    html += '<div class="span2"><button class="btn" type="submit">Save keys</button></div>';
    html += '</form></div></div>';
    root.innerHTML = html;
    var form = $('#keys-form', root);
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var body = {};
      keys.forEach(function (k) {
        var inp = form.querySelector('[data-key="' + k[0] + '"]');
        var v = (inp && inp.value) ? String(inp.value).trim() : '';
        if (v) body[k[0]] = v;
      });
      var baseInp = form.querySelector('#vtpass-base-url');
      if (baseInp && String(baseInp.value || '').trim()) body.vtpassBaseUrl = String(baseInp.value).trim();
      if (!Object.keys(body).length) { toast('Enter at least one key to save.', 'err'); return; }
      try {
        await api('POST', '/api/admin/settings', body);
        toast('Keys saved.', 'ok');
        await showTab(S.tab);
      } catch (err) {
        toast((err && err.message) || 'Request failed.', 'err');
      }
    });
  }

  function withdrawalCard(w) {
    var status = w.status || 'pending';
    var cust = w.customer ? (w.customer.name || 'Unknown customer') : 'Unknown customer';
    var html = '<article class="item-card">';
    html += '<div class="row between wrap top">';
    html += '<div class="grow">';
    html += '<b>' + esc(cust) + '</b> <span class="badge ' + esc(status) + '">' + esc(status) + '</span>';
    html += '<div class="small muted mt-1">Withdrawal #' + esc(w.id) + ' · ' + fmtDate(w.createdAt) + '</div>';
    html += '</div>';
    html += '<div class="right"><div class="gold-text">' + esc(money(w.amountNaira)) + '</div>';
    if (status === 'pending') {
      html += '<div class="row wrap mt-2">';
      html += '<button class="btn btn-ok btn-sm" type="button" data-act="withdrawal-decision" data-id="' + esc(w.id) + '" data-decision="paid">Mark paid</button>';
      html += '<button class="btn btn-danger btn-sm" type="button" data-act="withdrawal-decision" data-id="' + esc(w.id) + '" data-decision="rejected">Reject</button>';
      html += '</div>';
    }
    html += '</div>';
    html += '</div>';
    html += '</article>';
    return html;
  }

  async function vWithdrawals(root) {
    var res = await api('GET', '/api/admin/withdrawals');
    var list = (res && res.withdrawals) || [];
    var html = '<div class="row between wrap"><div><h1>Withdrawals</h1><p class="muted">Withdrawal requests from customers. Pending requests can be marked paid or rejected.</p></div></div>';
    if (!list.length) {
      html += '<div class="empty mt-3"><b>No withdrawals yet</b></div>';
    } else {
      html += '<div class="item-card">' + list.map(withdrawalCard).join('') + '</div>';
    }
    root.innerHTML = html;
  }

  function fundingCard(f) {
    var status = f.status || 'pending';
    var cust = f.customer ? (f.customer.name || 'Unknown customer') : 'Unknown customer';
    var html = '<article class="item-card">';
    html += '<div class="row between wrap top">';
    html += '<div class="grow">';
    html += '<b>' + esc(cust) + '</b> <span class="badge ' + esc(status) + '">' + esc(status) + '</span>';
    html += '<div class="small muted mt-1">Ref ' + esc(f.ref) + ' · ' + esc(f.method) + ' · ' + fmtDate(f.createdAt) + '</div>';
    html += '</div>';
    html += '<div class="right"><div class="gold-text">' + esc(money(f.amountNaira)) + '</div></div>';
    html += '</div>';
    html += '</article>';
    return html;
  }

  async function vFunding(root) {
    var res = await api('GET', '/api/admin/funding');
    var list = (res && res.funding) || [];
    var html = '<div class="row between wrap"><div><h1>Funding</h1><p class="muted">Wallet funding requests. Money is credited to a customer only when the payment provider confirms.</p></div></div>';
    if (!list.length) {
      html += '<div class="empty mt-3"><b>No funding requests yet</b></div>';
    } else {
      html += '<div class="item-card">' + list.map(fundingCard).join('') + '</div>';
    }
    root.innerHTML = html;
  }

  function orderCard(t) {
    var status = t.status || 'pending';
    var typeLabel = TYPE_LABELS[t.type] || t.type;
    var cust = t.customer ? (t.customer.name || 'Unknown customer') : 'Unknown customer';
    var html = '<article class="item-card">';
    html += '<div class="row between wrap top">';
    html += '<div class="grow">';
    html += '<b>' + esc(t.description || typeLabel) + '</b> ';
    html += '<span class="badge ' + esc(status) + '">' + esc(status) + '</span>';
    html += '<div class="small muted mt-1">' + esc(cust) + ' · ' + esc(typeLabel) + ' · ' + fmtDate(t.createdAt) + '</div>';
    if (status === 'pending' && PURCHASE_TYPES.indexOf(t.type) !== -1) {
      html += '<div class="row wrap mt-2">';
      html += '<button class="btn btn-ok btn-sm" type="button" data-act="order-decision" data-id="' + esc(t.id) + '" data-status="delivered">Mark delivered</button>';
      html += '<button class="btn btn-danger btn-sm" type="button" data-act="order-decision" data-id="' + esc(t.id) + '" data-status="failed">Mark failed</button>';
      html += '</div>';
    }
    html += '</div>';
    html += '<div class="right"><div class="gold-text">' + esc(money(t.amountNaira)) + '</div></div>';
    html += '</div>';
    html += '</article>';
    return html;
  }

  async function vOrders(root) {
    var res = await api('GET', '/api/admin/transactions');
    var list = (res && res.transactions) || [];
    var html = '<div class="row between wrap"><div><h1>Orders</h1><p class="muted">All top-up orders and gift card sales. Pending top-up orders can be delivered or failed (failed refunds the customer).</p></div></div>';
    if (!list.length) {
      html += '<div class="empty mt-3"><b>No transactions yet</b></div>';
    } else {
      html += '<div class="item-card">' + list.map(orderCard).join('') + '</div>';
    }
    root.innerHTML = html;
  }

  async function vLog(root) {
    var res = await api('GET', '/api/admin/log');
    var log = (res && res.log) || [];
    var html = '<div class="row between wrap"><div><h1>Admin Log</h1><p class="muted">Who did what, and when.</p></div></div>';
    if (!log.length) {
      html += '<div class="empty mt-3"><b>No admin actions yet</b></div>';
    } else {
      html += '<div class="table-wrap"><table class="data"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Detail</th></tr></thead><tbody>';
      log.forEach(function (l) {
        html += '<tr><td class="nowrap">' + esc(fmtDate(l.at)) + '</td><td>' + esc(l.actor || '—') + '</td><td>' + esc(l.action || '—') + '</td><td>' + esc(l.detail || '—') + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }
    root.innerHTML = html;
  }

  async function vAlerts(root) {
    var res = await api('GET', '/api/admin/alerts');
    var alerts = (res && res.alerts) || [];
    var html = '<div class="row between wrap"><div><h1>Alerts</h1><p class="muted">Security and balance alerts from the shop.</p></div></div>';
    if (!alerts.length) {
      html += '<div class="empty mt-3"><b>No alerts</b></div>';
    } else {
      html += '<div class="item-card">' + alerts.map(function (a) {
        return '<article class="item-card"><div class="row between wrap top"><div class="grow"><span class="badge neutral">' + esc(a.kind || 'alert') + '</span><div class="mt-1">' + esc(a.message || '') + '</div></div></div></article>';
      }).join('') + '</div>';
    }
    root.innerHTML = html;
  }

  async function vSettings(root) {
    var res = await api('GET', '/api/admin/settings');
    var s = (res && res.settings) || {};
    var html = '<div class="row between wrap"><div><h1>Settings</h1><p class="muted">Shop details: the gift card spread and the support contact.</p></div></div>';
    html += '<div class="card flat mt-3"><div class="card-title"><h3>Shop settings</h3></div>';
    html += '<form id="settings-form" class="form-grid mt-2" novalidate>';
    html += '<div class="field"><label for="set-spread">Gift card spread (%)</label><input id="set-spread" class="input" type="number" min="0" max="50" value="' + esc(String(s.spread == null ? 5 : s.spread)) + '"></div>';
    html += '<div class="field"><label for="set-email">Support email</label><input id="set-email" class="input" type="email" value="' + esc(String(s.supportEmail || '')) + '"></div>';
    html += '<div class="field"><label for="set-phone">Support phone</label><input id="set-phone" class="input" value="' + esc(String(s.supportPhone || '')) + '"></div>';
    html += '<div class="span2"><button class="btn" type="submit">Save settings</button></div>';
    html += '</form></div></div>';
    root.innerHTML = html;
    var form = $('#settings-form', root);
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var spread = Number($('#set-spread', root).value);
      if (!Number.isInteger(spread) || spread < 0 || spread > 50) { toast('Spread must be a whole number from 0% to 50%.', 'err'); return; }
      var body = { spread: spread };
      var email = String($('#set-email', root).value || '').trim();
      if (email) {
        if (!isEmailStr(email)) { toast('Enter a valid support email address.', 'err'); return; }
        body.supportEmail = email;
      }
      var phone = String($('#set-phone', root).value || '').trim();
      if (phone) body.supportPhone = phone;
      try {
        await api('POST', '/api/admin/settings', body);
        toast('Settings saved.', 'ok');
        await showTab(S.tab);
      } catch (err) {
        toast((err && err.message) || 'Request failed.', 'err');
      }
    });
  }

  async function vPassword(root) {
    var html = '<div class="row between wrap"><div><h1>Change admin password</h1><p class="muted">Use the current admin password, then choose a new one (at least 8 characters).</p></div></div>';
    html += '<div class="card flat mt-3"><div class="card-title"><h3>New admin password</h3></div>';
    html += '<form id="pwd-form" class="form-grid mt-2" novalidate>';
    html += '<div class="field"><label for="pwd-current">Current password</label><input id="pwd-current" class="input" type="password" autocomplete="current-password"></div>';
    html += '<div class="field"><label for="pwd-new">New password</label><input id="pwd-new" class="input" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>';
    html += '<div class="field"><label for="pwd-confirm">Confirm new password</label><input id="pwd-confirm" class="input" type="password" autocomplete="new-password"></div>';
    html += '<div class="span2"><button class="btn" type="submit">Update password</button></div>';
    html += '</form></div></div>';
    root.innerHTML = html;
    var form = $('#pwd-form', root);
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var current = String($('#pwd-current', root).value || '');
      var next = String($('#pwd-new', root).value || '');
      var confirm = String($('#pwd-confirm', root).value || '');
      if (!current) { toast('Enter your current password.', 'err'); return; }
      if (next.length < 8) { toast('Use a new admin password of at least 8 characters.', 'err'); return; }
      if (next !== confirm) { toast('The two new passwords do not match.', 'err'); return; }
      if (next === current) { toast('Choose a new password that is different from the current one.', 'err'); return; }
      try {
        await api('POST', '/api/admin/password', { currentPassword: current, newPassword: next });
        toast('Admin password updated.', 'ok');
        await showTab(S.tab);
      } catch (err) {
        toast((err && err.message) || 'Request failed.', 'err');
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* start                                                            */
  /* ---------------------------------------------------------------- */

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
