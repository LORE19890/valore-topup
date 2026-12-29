/* Valore Top Up — Admin console core: auth, chrome, router */
(function () {
  'use strict';
  const { $, esc, icon, api, toast, setBusy, showError } = V;

  const A = (window.A = {
    boot: null,
    me: { role: null },
    tab: 'overview',
    data: {},
    selThread: null,
    txFilters: { status: '', type: '', q: '' },
    views: {},
  });

  const TABS = [
    ['overview', 'Overview', 'shield'],
    ['funding', 'Funding', 'bank'],
    ['customers', 'Customers', 'user'],
    ['transactions', 'Transactions', 'receipt'],
    ['messages', 'Messages', 'support'],
    ['promos', 'Promos', 'gift'],
    ['settings', 'Settings', 'lock'],
  ];

  A.load = async (tab, force) => {
    if (!force && A.data[tab]) return A.data[tab];
    const res = await api('GET', '/api/admin/' + tab);
    A.data[tab] = res;
    return res;
  };

  A.reload = () => {
    A.data = {};
    A.render();
  };

  /* ------------------------------------------------------------------ */
  /* chrome                                                              */
  /* ------------------------------------------------------------------ */
  function renderChrome() {
    V.applyTheme();
    const tabsEl = $('#tabs');
    const authEl = $('#auth-area');
    if (!tabsEl || !authEl) return;
    if (A.me && A.me.role === 'owner') {
      tabsEl.innerHTML = TABS.map(([id, label, ico]) =>
        `<button class="tab-btn" type="button" data-atab="${id}" aria-label="${label} tab" ${A.tab === id ? 'aria-current="page"' : ''}>${icon(ico)}<span>${label}</span></button>`
      ).join('');
      const o = A.me.owner || {};
      const initials = String(o.name || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
      authEl.innerHTML = `<a class="btn btn-sm btn-ghost hide-sm" href="/">Open shop</a>
        <span class="user-chip" title="Owner · ${esc(o.email || '')}"><span class="avatar">${esc(initials)}</span><span class="nm">${esc(String(o.name || 'Owner').split(' ')[0])}</span></span>
        <button class="icon-btn" type="button" id="admin-signout" aria-label="Sign out" title="Sign out">${icon('logout')}</button>`;
      const so = $('#admin-signout');
      if (so) so.addEventListener('click', signOut);
    } else {
      tabsEl.innerHTML = '';
      authEl.innerHTML = '';
    }
  }

  async function signOut() {
    try { await api('POST', '/api/logout', {}); } catch (e) { /* ignore */ }
    A.me = { role: null };
    A.data = {};
    A.selThread = null;
    A.tab = 'overview';
    toast('Signed out.');
    A.render();
  }

  /* ------------------------------------------------------------------ */
  /* router / render                                                     */
  /* ------------------------------------------------------------------ */
  A.render = async () => {
    if (!A.boot) return;
    renderChrome();
    const el = $('#view');
    if (!el) return;

    if (A.me && A.me.role === 'customer') { renderCustomerNotice(el); return; }

    if (!(A.me && A.me.role === 'owner')) {
      if (!A.boot.hasOwner) { renderSetup(el); bindSetup(); }
      else { renderLogin(el); bindLogin(); }
      return;
    }

    const tab = A.tab;
    const fn = A.views[tab] || A.views.overview;
    el.innerHTML = `<div id="admin-content"><div class="card"><p class="muted">Loading…</p></div></div>`;
    try {
      if (!A.data[tab]) await A.load(tab);
      if (A.tab !== tab || !(A.me && A.me.role === 'owner')) return;
      const root = $('#admin-content');
      if (root) fn(root, A.data[tab]);
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        A.me = { role: null };
        A.data = {};
        try { A.boot = await api('GET', '/api/bootstrap'); } catch (e2) { /* ignore */ }
        A.render();
        return;
      }
      const root = $('#admin-content');
      if (!root) return;
      root.innerHTML = `<div class="card"><div class="alert alert-error" role="alert">${esc(e.message)}</div><button class="btn mt-3" type="button" id="tab-retry">Try again</button></div>`;
      const b = $('#tab-retry');
      if (b) b.addEventListener('click', () => A.render());
    }
  };

  A.init = async () => {
    try {
      const boot = await api('GET', '/api/bootstrap');
      A.boot = boot;
      A.me = boot.me || { role: null };
      A.render();
    } catch (e) {
      const el = $('#view');
      if (el) {
        el.innerHTML = `<div class="card" style="max-width:520px;margin:30px auto"><h2>Could not load the admin console</h2><p class="muted mt-1">${esc(e.message)}</p><div class="mt-3"><button class="btn" type="button" id="admin-retry">Try again</button></div></div>`;
        const b = $('#admin-retry');
        if (b) b.addEventListener('click', () => A.init());
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* first-time setup                                                    */
  /* ------------------------------------------------------------------ */
  function renderSetup(el) {
    el.innerHTML = `<div class="login-wrap" style="max-width:600px"><div class="card">
      <div class="tiny gold-text" style="letter-spacing:.18em;text-transform:uppercase;font-weight:800">First-time setup</div>
      <h1 class="mt-1">Create the owner account</h1>
      <p class="muted mt-1">This is the shop owner (admin) account. It is created once. After that, only this email and password open the admin console.</p>
      <div id="setup-error" class="mt-2"></div>
      <form id="setup-form" class="form-grid mt-2" novalidate>
        <div class="field span2"><label for="setup-name">Owner full name</label><input id="setup-name" class="input" autocomplete="name" placeholder="e.g. Ada Obi" maxlength="80" required></div>
        <div class="field"><label for="setup-email">Owner email address</label><input id="setup-email" class="input" type="email" autocomplete="email" placeholder="owner@example.com" required></div>
        <div class="field"><label for="setup-phone">Owner phone number</label><input id="setup-phone" class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="0803 123 4567" required></div>
        <div class="field"><label for="setup-password">Admin password</label><input id="setup-password" class="input" type="password" autocomplete="new-password" placeholder="At least 8 characters" required></div>
        <div class="field"><label for="setup-confirm">Confirm password</label><input id="setup-confirm" class="input" type="password" autocomplete="new-password" placeholder="Type it again" required></div>
        <div class="span2"><button class="btn btn-lg btn-block" type="submit">Create owner account</button></div>
      </form>
      <p class="small muted mt-2">Keep this login safe — anyone with it can approve payments and move wallet balances. Customers sign in on the <a href="/">shop page</a> instead.</p>
    </div></div>`;
  }

  function bindSetup() {
    const form = $('#setup-form');
    if (!form) return;
    const btn = form.querySelector('button[type=submit]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('#setup-error', '');
      const name = $('#setup-name').value.trim();
      const email = $('#setup-email').value.trim();
      const phone = $('#setup-phone').value.trim();
      const password = $('#setup-password').value;
      const confirm = $('#setup-confirm').value;
      if (name.length < 2) return showError('#setup-error', 'Enter the owner’s full name.');
      if (!V.validEmail(email)) return showError('#setup-error', 'Enter a valid email address.');
      if (!V.validNgPhone(phone)) return showError('#setup-error', 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.');
      if (password.length < 8) return showError('#setup-error', 'Use an admin password of at least 8 characters.');
      if (password !== confirm) return showError('#setup-error', 'The two passwords do not match.');
      setBusy(btn, true, 'Creating account…');
      try {
        const res = await api('POST', '/api/admin/setup', { name, email, phone, password });
        A.me = res.me;
        A.boot.hasOwner = true;
        A.data = {};
        A.tab = 'overview';
        toast('Owner account created. Welcome to your shop console.', 'ok');
        A.render();
      } catch (err) {
        showError('#setup-error', err.message);
        setBusy(btn, false);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* admin login                                                         */
  /* ------------------------------------------------------------------ */
  function renderLogin(el) {
    el.innerHTML = `<div class="login-wrap"><div class="card">
      <div class="tiny gold-text" style="letter-spacing:.18em;text-transform:uppercase;font-weight:800">Owner console</div>
      <h1 class="mt-1">Admin sign in</h1>
      <p class="muted mt-1">This console is for the shop owner only. Customers sign in on the shop page.</p>
      <div id="admin-login-error" class="mt-2"></div>
      <form id="admin-login-form" class="stack mt-2" novalidate>
        <div class="field"><label for="admin-email">Owner email address</label><input id="admin-email" class="input" type="email" autocomplete="username" placeholder="owner@example.com" required></div>
        <div class="field"><label for="admin-password">Admin password</label><input id="admin-password" class="input" type="password" autocomplete="current-password" placeholder="Your admin password" required></div>
        <button class="btn btn-lg btn-block" type="submit">Sign in to console</button>
      </form>
      <p class="center small muted mt-3"><a href="/">← Back to the shop</a></p>
    </div></div>`;
  }

  function bindLogin() {
    const form = $('#admin-login-form');
    if (!form) return;
    const btn = form.querySelector('button[type=submit]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('#admin-login-error', '');
      const email = $('#admin-email').value.trim();
      const password = $('#admin-password').value;
      if (!V.validEmail(email)) return showError('#admin-login-error', 'Enter the owner email address.');
      if (!password) return showError('#admin-login-error', 'Enter the admin password.');
      setBusy(btn, true, 'Signing in…');
      try {
        const res = await api('POST', '/api/admin/login', { email, password });
        A.me = res.me;
        A.data = {};
        A.tab = 'overview';
        A.selThread = null;
        toast('Signed in to the owner console.', 'ok');
        A.render();
      } catch (err) {
        showError('#admin-login-error', err.message);
        setBusy(btn, false);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* customer cookie notice                                              */
  /* ------------------------------------------------------------------ */
  function renderCustomerNotice(el) {
    el.innerHTML = `<div class="login-wrap"><div class="card">
      <h2>You are signed in as a customer</h2>
      <p class="muted mt-2">The admin console needs the shop owner account. Sign out of your customer account on this browser, then sign in with the owner email and password.</p>
      <div class="row wrap mt-3">
        <button class="btn" type="button" id="cust-signout">Sign out &amp; continue</button>
        <a class="btn btn-ghost" href="/">Back to the shop</a>
      </div>
    </div></div>`;
    const b = $('#cust-signout');
    if (b) b.addEventListener('click', signOut);
  }

  /* ------------------------------------------------------------------ */
  /* tab clicks (tabs + in-page shortcuts)                               */
  /* ------------------------------------------------------------------ */
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target.closest('[data-atab]') : null;
    if (!t) return;
    e.preventDefault();
    if (!(A.me && A.me.role === 'owner')) return;
    A.tab = t.dataset.atab;
    A.render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  });

  document.addEventListener('DOMContentLoaded', () => {
    V.applyTheme();
    A.init();
  });
})();
