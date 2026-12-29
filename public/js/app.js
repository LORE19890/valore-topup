/* Valore Top Up â€” customer front-end.
   Vanilla JS: no framework, no build step.
   Loaded with <script src="/js/app.js" defer></script>
*/
(function () {
  'use strict';

  // ==================================================================
  // helpers
  // ==================================================================

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const fmtMoney = (n) => 'â‚¦' + Number(n || 0).toLocaleString('en-NG');

  const statusText = (s) => String(s || '').replace(/^\w/, (c) => c.toUpperCase());

  const fmtDate = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  function toast(msg, type) {
    const wrap = $('#toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; }, 3600);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 4000);
  }

  // API helper: same-origin fetch (keeps the auth cookie), JSON bodies.
  async function api(method, path, body) {
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
      opts.headers['content-type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch(path, opts);
    } catch (e) {
      const err = new Error('Could not reach the server. Please try again.');
      err.network = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* non-JSON response */ }
    if (!res.ok) {
      const err = new Error((data && data.error) ? data.error : ('Request failed (HTTP ' + res.status + ').'));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // ==================================================================
  // device id (sent in register/login payloads)
  // ==================================================================

  function ensureDeviceId() {
    let id = null;
    try { id = localStorage.getItem('valore_device_id'); } catch (e) { /* ignore */ }
    if (!id) {
      id = 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem('valore_device_id', id); } catch (e) { /* ignore */ }
    }
    return id;
  }

  // ==================================================================
  // theme
  // ==================================================================

  function currentTheme() {
    let t = null;
    try { t = document.documentElement.getAttribute('data-theme'); } catch (e) { /* ignore */ }
    if (t !== 'light') t = 'dark';
    return t;
  }

  function applyTheme(t) {
    t = t || currentTheme();
    try { document.documentElement.setAttribute('data-theme', t); } catch (e) { /* ignore */ }
  }

  function toggleTheme() {
    const t = currentTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('valore-theme', t); } catch (e) { /* ignore */ }
    applyTheme(t);
  }

  // ==================================================================
  // state
  // ==================================================================

  const S = {
    boot: null,
    me: null,          // { role: 'customer', account: {...} } or null
    overview: null,    // from GET /api/me/overview
    view: 'home',
    shopTab: 'data',   // current shop sub-view: data | airtime | electricity | cable | giftcard
    authMode: 'login', // for the auth view: 'login' | 'register'
    otpPhone: null,    // phone waiting for the login OTP step
  };

  function isCustomer() {
    return !!(S.me && S.me.role === 'customer');
  }

  function bootData() {
    return S.boot || {};
  }

  function getNetworks() {
    const plans = bootData().dataPlans || [];
    return Array.from(new Set(plans.map((p) => p.network)));
  }

  function getPlansForNetwork(n) {
    return (bootData().dataPlans || []).filter((p) => p.network === n);
  }

  function findPlan(id) {
    return (bootData().dataPlans || []).find((p) => p.id === id) || null;
  }

  function getAirtimeAmounts() {
    return bootData().airtimeAmounts || [100, 200, 500, 1000, 2000];
  }

  function getElectricityAmounts() {
    return bootData().electricityAmounts || [1000, 2000, 5000, 10000];
  }

  function getDiscos() {
    return bootData().discos || [];
  }

  function getCableProviders() {
    return ['DSTV', 'GOtv', 'Startimes'];
  }

  function getCablePackagesForProvider(p) {
    return (bootData().cablePackages || []).filter((x) => x.provider === p);
  }

  function findCablePackage(id) {
    return (bootData().cablePackages || []).find((x) => x.id === id) || null;
  }

  function getGiftBrands() {
    return bootData().giftBrands || ['Apple / iTunes', 'Steam', 'Razer Gold', 'Amazon', 'Google Play'];
  }

  function getGiftCountries() {
    return bootData().giftCountries || ['USA', 'Global', 'UK', 'Canada', 'Australia', 'France', 'Germany', 'Italy', 'Spain', 'Netherlands'];
  }

  // GIFT_CODE_RULES from src/data.js: length and (for Apple) required prefix.
  const GIFT_CODE_RULES = {
    'Apple / iTunes': { len: 16, prefix: 'X' },
    'Steam': { len: 15 },
    'Razer Gold': { len: 14 },
    'Amazon': { len: 14 },
    'Google Play': { len: 16 },
  };

  // Brand colours for the logo marks.
  const BRAND_COLORS = {
    'MTN': '#1ba760',
    'Glo': '#0b6bc4',
    'Airtel': '#ff6b35',
    '9mobile': '#9b59b6',
    'Apple / iTunes': '#111111',
    'Steam': '#171a21',
    'Razer Gold': '#e8b931',
    'Amazon': '#ff9900',
    'Google Play': '#4285f4',
  };

  function brandMark(name) {
    const label = String(name || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || '?';
    return '<span class="brand-mark" style="background:' + (BRAND_COLORS[name] || '#666') + '">' + esc(label) + '</span>';
  }

  // ==================================================================
  // bootstrap / account loading
  // ==================================================================

  async function loadOverview() {
    try {
      const o = await api('GET', '/api/me/overview');
      S.overview = o;
      if (S.me && S.me.account && o && o.account) {
        S.me.account = Object.assign({}, S.me.account, { balanceNaira: o.account.balanceNaira, hasPin: o.account.hasPin });
      }
    } catch (e) {
      // not signed in or request failed: ignore (views guard on isCustomer())
    }
  }

  async function boot() {
    try { applyTheme('dark'); } catch (e) { /* ignore */ }
    try {
      const b = await api('GET', '/api/bootstrap');
      S.boot = b;
      if (b.me && b.me.role) S.me = b.me;
      if (isCustomer()) await loadOverview();
      renderChrome();
      renderView(S.view || 'home');
    } catch (e) {
      toast(e.message, 'err');
      const el = $('#view');
      if (el) {
        el.innerHTML = '<div class="card"><h2>Could not load Valore Top Up</h2><p class="form-note">' + esc(e.message) + '</p></div>';
      }
    }
  }

  // ==================================================================
  // chrome (header auth area, bottom nav, theme toggle)
  // ==================================================================

  function renderChrome() {
    const authEl = $('#auth-area');
    if (authEl) {
      if (isCustomer()) {
        const a = S.me.account || {};
        const name = a.name ? String(a.name).split(' ')[0] : '?';
        const initials = String(a.name || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
        const bal = (a.balanceNaira != null) ? fmtMoney(a.balanceNaira) : '--';
        authEl.innerHTML =
          '<span class="user-chip" title="' + esc(a.name || '') + '"><span class="avatar">' + esc(initials) + '</span><span class="nm">' + esc(name) + '</span></span>' +
          '<span class="header-balance">Wallet: <b>' + esc(bal) + '</b></span>' +
          '<button type="button" class="icon-btn" data-action="signout" aria-label="Sign out" title="Sign out">Sign out</button>';
      } else {
        authEl.innerHTML =
          '<button type="button" class="btn btn-sm" data-auth="signup">Sign up</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-auth="login">Log in</button>';
      }
    }
    const btns = $$('#bottom-nav button');
    btns.forEach((b) => {
      if (S.view === b.dataset.nav) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    const tt = $('#theme-toggle');
    if (tt) tt.textContent = currentTheme() === 'dark' ? 'Light' : 'Dark';
  }

  async function signOut() {
    try { await api('POST', '/api/logout', {}); } catch (e) { /* ignore */ }
    S.me = null;
    S.overview = null;
    renderChrome();
    nav('home');
  }

  // ==================================================================
  // router
  // ==================================================================

  function nav(view, opts) {
    opts = opts || {};
    // Wallet / History are customer-only: a visitor sees a prompt.
    if ((view === 'wallet' || view === 'history') && !isCustomer()) {
      renderView('prompt', 'Sign up to see your buysâ€¦');
      return;
    }
    if (view === 'shop' && opts.tab) S.shopTab = opts.tab;
    S.view = view;
    renderView(view);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function renderPrompt(msg) {
    return '<div class="card"><h2>Sign up needed</h2><p class="form-note">' + esc(msg) + '</p></div>';
  }

  function renderView(name, promptMsg) {
    const el = $('#view');
    if (!el) return;
    if (promptMsg) {
      el.innerHTML = renderPrompt(promptMsg);
      return;
    }
    let html = '';
    if (name === 'home') html = renderHome();
    else if (name === 'shop') html = renderShop();
    else if (name === 'wallet') html = renderWallet();
    else if (name === 'history') html = renderHistory();
    else if (name === 'support') html = renderSupport();
    else if (name === 'auth') html = renderAuth();
    else html = '';
    el.innerHTML = html;
    refreshForms(el);
  }

  // Refresh dynamic bits of rendered forms (plan lists, totals, pin rows, gift payout).
  function refreshForms(root) {
    const r = root || document;
    r.querySelectorAll('form').forEach((f) => {
      if (!f.dataset.submit) return;
      switch (f.dataset.submit) {
        case 'shop-data': refreshDataForm(f); break;
        case 'shop-airtime': refreshAmountForm(f); break;
        case 'shop-electrical': refreshAmountForm(f); break;
        case 'shop-cable': refreshCableForm(f); break;
        case 'giftcard': refreshGiftForm(f); break;
        default: break;
      }
    });
  }

  // ==================================================================
  // views: Home
  // ==================================================================

  function getBuyAgainTx() {
    if (!isCustomer()) return null;
    const txs = (S.overview && S.overview.transactions) || [];
    const purchaseTypes = ['data', 'airtime', 'electricity', 'cable'];
    return txs.find((t) => purchaseTypes.includes(t.type)) || null;
  }

  function renderPriceCards() {
    const plans = bootData().dataPlans || [];
    if (!plans.length) return '';
    const networks = Array.from(new Set(plans.map((p) => p.network)));
    return '<div class="price-grid">' + networks.map((n) => {
      const nPlans = plans.filter((p) => p.network === n);
      const rows = nPlans.map((p) => '<div class="rate-row"><span>' + esc(p.size) + '</span><b>' + fmtMoney(p.priceNaira) + '</b></div>').join('');
      return '<div class="card price-card"><h3>' + brandMark(n) + ' ' + esc(n) + '</h3><div class="rate-list">' + rows + '</div></div>';
    }).join('') + '</div>';
  }

  function renderGiftStrip() {
    const brands = getGiftBrands();
    return '<div class="gift-strip">' + brands.map((b) => '<div class="gift-item">' + brandMark(b) + '<span>' + esc(b) + '</span></div>').join('') + '</div>';
  }

  function renderHome() {
    let html = '';
    const again = getBuyAgainTx();
    if (again) {
      const tab = again.type === 'airtime' ? 'airtime' : again.type === 'data' ? 'data' : again.type === 'electricity' ? 'electricity' : 'cable';
      html += '<div class="card buy-again"><h3>Buy again</h3><p>Buy again: ' + esc(again.description || again.type) + '</p><button class="btn btn-sm" type="button" data-nav="shop" data-tab="' + esc(tab) + '">Go to the shop</button></div>';
    }
    html += '<div class="section-head"><h2>Price list</h2><p>Prices in naira. Data, airtime, electricity and cable TV.</p></div>';
    html += renderPriceCards();
    html += '<div class="section-head"><h2>Gift cards</h2><p>Five brands. See the exact naira you will receive.</p></div>';
    html += renderGiftStrip();
    return html;
  }

  // ==================================================================
  // views: Shop
  // ==================================================================

  function renderShopTabs() {
    const tabs = [
      ['data', 'Data'],
      ['airtime', 'Airtime'],
      ['electricity', 'Electricity'],
      ['cable', 'Cable TV'],
      ['giftcard', 'Gift Cards'],
    ];
    return '<div class="seg" id="shop-tabs">' + tabs.map(([id, label]) =>
      '<button type="button" class="seg-btn"' + (S.shopTab === id ? ' aria-selected="true"' : '') + ' data-tab="' + id + '">' + esc(label) + '</button>').join('') + '</div>';
  }

  function renderShop() {
    let html = renderShopTabs();
    if (S.shopTab === 'data') html += renderDataFormHtml();
    else if (S.shopTab === 'airtime') html += renderAirtimeFormHtml();
    else if (S.shopTab === 'electricity') html += renderElectricityFormHtml();
    else if (S.shopTab === 'cable') html += renderCableFormHtml();
    else if (S.shopTab === 'giftcard') html += renderGiftFormHtml();
    return '<div class="card">' + html + '</div>';
  }

  function renderDataFormHtml() {
  return '<form class="form" data-submit="shop-data" novalidate>' +
    '<div class="field"><label>Network</label>' +
    '<select name="network" required>' +
    '<option value="">Choose a network</option>' +
    getNetworks().map((n) => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Data plan</label><select name="planId" required></select></div>' +
    '<div class="field"><label>Phone number</label><input type="tel" name="phone" required placeholder="e.g. 08012345678"></div>' +
    '<div class="field" id="pin-row" style="display:none"><label>Transaction PIN</label><input type="password" name="pin" maxlength="4" inputmode="numeric" placeholder="4-digit PIN (required for orders of â‚¦10,000 or more)"></div>' +
    '<div class="total-row"><span>Total</span><b>&mdash;</b></div>' +
    '<button class="btn btn-block" type="submit">Buy data</button>' +
  '</form>';
  }

  function renderAirtimeFormHtml() {
  return '<form class="form" data-submit="shop-airtime" novalidate>' +
    '<div class="field"><label>Network</label>' +
    '<select name="network" required>' +
    '<option value="">Choose a network</option>' +
    getNetworks().map((n) => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Amount</label>' +
    '<select name="amountNaira" required>' +
    '<option value="">Choose an amount</option>' +
    getAirtimeAmounts().map((a) => '<option value="' + a + '">â‚¦' + a + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Phone number</label><input type="tel" name="phone" required placeholder="e.g. 08012345678"></div>' +
    '<div class="total-row"><span>Total</span><b>&mdash;</b></div>' +
    '<button class="btn btn-block" type="submit">Buy airtime</button>' +
  '</form>';
  }

  function renderElectricityFormHtml() {
  return '<form class="form" data-submit="shop-electrical" novalidate>' +
    '<div class="field"><label>Electricity company</label>' +
    '<select name="disco" required>' +
    '<option value="">Choose a disco</option>' +
    getDiscos().map((d) => '<option value="' + esc(d) + '">' + esc(d) + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Amount</label>' +
    '<select name="amountNaira" required>' +
    '<option value="">Choose an amount</option>' +
    getElectricityAmounts().map((a) => '<option value="' + a + '">â‚¦' + a + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Meter number</label><input type="text" name="meterNumber" required placeholder="6 to 15 digits"></div>' +
    '<div class="field" id="pin-row" style="display:none"><label>Transaction PIN</label><input type="password" name="pin" maxlength="4" inputmode="numeric" placeholder="4-digit PIN (required for orders of â‚¦10,000 or more)"></div>' +
    '<div class="total-row"><span>Total</span><b>&mdash;</b></div>' +
    '<button class="btn btn-block" type="submit">Buy electricity token</button>' +
  '</form>';
  }

  function renderCableFormHtml() {
  return '<form class="form" data-submit="shop-cable" novalidate>' +
    '<div class="field"><label>Provider</label>' +
    '<select name="provider" required>' +
    '<option value="">Choose a provider</option>' +
    getCableProviders().map((p) => '<option value="' + esc(p) + '">' + esc(p) + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Package</label><select name="packageId" required></select></div>' +
    '<div class="field"><label>Smartcard / IUC number</label><input type="text" name="smartcardNumber" required placeholder="6 to 15 digits"></div>' +
    '<div class="field" id="pin-row" style="display:none"><label>Transaction PIN</label><input type="password" name="pin" maxlength="4" inputmode="numeric" placeholder="4-digit PIN (required for orders of â‚¦10,000 or more)"></div>' +
    '<div class="total-row"><span>Total</span><b>&mdash;</b></div>' +
    '<button class="btn btn-block" type="submit">Buy cable TV</button>' +
  '</form>';
  }

  function renderGiftFormHtml() {
  const brands = getGiftBrands();
  const countries = getGiftCountries();
  return '<form class="form" data-submit="giftcard" novalidate>' +
    '<div class="field"><label>Brand</label>' +
    '<select name="brand" required>' +
    '<option value="">Choose a brand</option>' +
    brands.map((b) => '<option value="' + esc(b) + '">' + esc(b) + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Country</label>' +
    '<select name="country" required>' +
    '<option value="">Choose a country</option>' +
    countries.map((c) => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('') +
    '</select></div>' +
    '<div class="field"><label>Card amount (face value, 1 to 500)</label><input type="number" name="faceValue" min="1" max="500" required></div>' +
    '<div class="field"><label>Quantity (1 to 100)</label><input type="number" name="quantity" min="1" max="100" value="1" required></div>' +
    '<div class="check"><input type="radio" name="sellMode" value="code" id="sell-code"><label for="sell-code">I have a card code</label></div>' +
    '<div class="check" id="code-row" style="display:none"><label>Card code</label><input type="text" name="cardCode" id="cardCode"></div>' +
    '<div class="check" id="photo-row" style="display:none"><label>Card photo (PNG, JPEG or WebP, under 1.5 MB)</label><input type="file" name="photo" id="photo" accept="image/png,image/jpeg,image/webp"></div>' +
    '<div class="total-row"><span>You will receive</span><b class="gift-payout" id="gift-payout">&mdash;</b></div>' +
    '<button class="btn btn-block" type="submit">Sell gift card</button>' +
  '</form>';
  }

  // ---- shop form refresh helpers ----

  function refreshDataForm(form) {
    const network = form.network.value;
    const planSel = form.querySelector('select[name="planId"]');
    const prev = planSel.value;
    planSel.innerHTML = '';
    getPlansForNetwork(network).forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.network + ' ' + p.size + ' â€” ' + fmtMoney(p.priceNaira);
      planSel.appendChild(o);
    });
    if (prev && Array.from(planSel.options).some((o) => o.value === prev)) planSel.value = prev;
    updateDataTotal(form);
  }

  function updateDataTotal(form) {
    const planId = form.querySelector('select[name="planId"]').value;
    const plan = findPlan(planId);
    const totalEl = form.querySelector('.total-row b');
    const pinRow = form.querySelector('#pin-row');
    if (!plan) {
      if (totalEl) totalEl.textContent = 'â€”';
      if (pinRow) pinRow.style.display = 'none';
      return;
    }
    if (totalEl) totalEl.textContent = fmtMoney(plan.priceNaira);
    if (pinRow) pinRow.style.display = plan.priceNaira >= 10000 ? '' : 'none';
  }

  function refreshCableForm(form) {
    const provider = form.provider.value;
    const pkgSel = form.querySelector('select[name="packageId"]');
    const prev = pkgSel.value;
    pkgSel.innerHTML = '';
    getCablePackagesForProvider(provider).forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.provider + ' ' + p.name + ' (' + p.period + ') â€” ' + fmtMoney(p.priceNaira);
      pkgSel.appendChild(o);
    });
    if (prev && Array.from(pkgSel.options).some((o) => o.value === prev)) pkgSel.value = prev;
    updateCableTotal(form);
  }

  function updateCableTotal(form) {
    const pkgId = form.querySelector('select[name="packageId"]').value;
    const pkg = findCablePackage(pkgId);
    const totalEl = form.querySelector('.total-row b');
    const pinRow = form.querySelector('#pin-row');
    if (!pkg) {
      if (totalEl) totalEl.textContent = 'â€”';
      if (pinRow) pinRow.style.display = 'none';
      return;
    }
    if (totalEl) totalEl.textContent = fmtMoney(pkg.priceNaira);
    if (pinRow) pinRow.style.display = pkg.priceNaira >= 10000 ? '' : 'none';
  }

  function refreshAmountForm(form) {
    const amount = Number(form.amountNaira.value) || 0;
    const totalEl = form.querySelector('.total-row b');
    if (totalEl) totalEl.textContent = fmtMoney(amount);
    const pinRow = form.querySelector('#pin-row');
    if (pinRow) pinRow.style.display = amount >= 10000 ? '' : 'none';
  }

  function refreshGiftForm(form) {
    const codeRow = form.querySelector('#code-row');
    const photoRow = form.querySelector('#photo-row');
    if (codeRow) codeRow.style.display = form.sellMode.value === 'code' ? '' : 'none';
    if (photoRow) photoRow.style.display = form.sellMode.value === 'photo' ? '' : 'none';
    updateGiftPayout(form);
  }

  function updateGiftPayout(form) {
    const brand = form.brand.value;
    const country = form.country.value;
    const faceValue = Number(form.faceValue.value) || 0;
    const quantity = Number(form.quantity.value) || 1;
    const payoutEl = form.querySelector('#gift-payout');
    if (!brand || !country || !faceValue || !quantity) {
      if (payoutEl) payoutEl.textContent = 'â€”';
      return;
    }
    const rates = bootData().giftRates || {};
    const entry = rates[brand] && rates[brand][country];
    if (!entry || entry.customer == null) {
      if (payoutEl) payoutEl.textContent = 'â€”';
      return;
    }
    const payout = entry.customer * faceValue * quantity;
    if (payoutEl) payoutEl.textContent = fmtMoney(payout);
  }

  // ==================================================================
  // views: Wallet / History / Support
  // ==================================================================

  function renderWallet() {
    if (!isCustomer()) return renderPrompt('Sign up to see your buysâ€¦');
    const acc = (S.overview && S.overview.account) || {};
    const bal = (acc.balanceNaira != null) ? fmtMoney(acc.balanceNaira) : '--';
    let html = '<div class="balance-card"><div class="lbl">Wallet balance</div><div class="amt">' + esc(bal) + '</div><div class="who">Account: ' + esc(acc.name || 'Customer') + '</div></div>';
    html += '<div class="card mt-2"><h3>Fund wallet</h3>' +
      '<form class="form" data-submit="fund" novalidate>' +
      '<div class="field"><label>Amount (â‚¦, at least 50)</label><input type="number" name="amountNaira" min="50" step="1" required></div>' +
      '<div class="field"><label>Payment method</label><select name="method" required><option value="">Choose a provider</option>' +
      ['Paystack', 'Flutterwave', 'Monnify'].map((m) => '<option value="' + esc(m) + '">' + esc(m) + '</option>').join('') +
      '</select></div>' +
      '<button class="btn btn-block" type="submit">Send funding request</button>' +
      '</form>' +
      '<p class="form-note">Your wallet is credited only when the provider confirms the payment.</p></div>';
    html += '<div class="card mt-2"><h3>Withdraw</h3>' +
      '<form class="form" data-submit="withdraw" novalidate>' +
      '<div class="field"><label>Amount (â‚¦)</label><input type="number" name="amountNaira" min="1" step="1" required></div>' +
      '<button class="btn btn-block" type="submit">Request withdrawal</button>' +
      '</form></div>';
    let pinFields = '';
    if (acc.hasPin) {
      pinFields = '<div class="field"><label>Current transaction PIN</label><input type="password" name="currentPin" maxlength="4" inputmode="numeric" required></div>';
    }
    pinFields += '<div class="field"><label>New transaction PIN (4 digits)</label><input type="password" name="newPin" maxlength="4" inputmode="numeric" required></div>' +
      '<div class="field"><label>Confirm new PIN</label><input type="password" name="confirmPin" maxlength="4" inputmode="numeric" required></div>';
    html += '<div class="card mt-2"><h3>Transaction PIN</h3>' +
      '<form class="form" data-submit="setpin" novalidate>' +
      pinFields +
      '<button class="btn btn-block" type="submit">Save PIN</button>' +
      '</form>' +
      '<p class="form-note">A 4-digit PIN is required for purchases of â‚¦10,000 or more.</p></div>';
    return html;
  }

  function txToHtml(t) {
    return '<div class="tx-card"><div class="tx-main">' +
      '<div class="grow"><div class="t">' + esc(t.description || t.type) + '</div>' +
      '<div class="s">' + esc(fmtDate(t.createdAt)) + '</div></div>' +
      '<div class="right"><b>' + (t.direction === 'credit' ? '+' : '-') + fmtMoney(t.amountNaira || 0) + '</b>' +
      '<span class="badge ' + esc(t.status) + '">' + esc(statusText(t.status)) + '</span>' +
      '</div>' +
    '</div></div>';
  }

  function giftToHtml(g) {
    return '<div class="tx-card"><div class="tx-main">' +
      '<div class="grow"><div class="t">' + esc((g.brand || '') + ' ' + (g.country || '') + ' card') + '</div>' +
      '<div class="s">' + esc(fmtDate(g.createdAt)) + ' Â· ' + esc(statusText(g.status)) + '</div></div>' +
      '<div class="right"><b>' + fmtMoney(g.payoutNaira || 0) + '</b>' +
      '<span class="badge ' + esc(g.status) + '">' + esc(statusText(g.status)) + '</span>' +
      '</div>' +
    '</div></div>';
  }

  function renderHistory() {
    if (!isCustomer()) return renderPrompt('Sign up to see your buysâ€¦');
    const txs = (S.overview && S.overview.transactions) || [];
    const gifts = (S.overview && S.overview.giftCards) || [];
    let html = '<div class="card"><h3>Transactions</h3>';
    if (!txs.length) html += '<p class="form-note">No transactions yet.</p>';
    html += txs.map(txToHtml).join('');
    html += '</div>';
    html += '<div class="card mt-2"><h3>Gift cards</h3>';
    if (!gifts.length) html += '<p class="form-note">No gift card sales yet.</p>';
    html += gifts.map(giftToHtml).join('');
    html += '</div>';
    return html;
  }

  function renderSupport() {
    const s = bootData().settings || {};
    const email = s.supportEmail || 'valoretopup@gmail.com';
    return '<div class="card"><h2>Support</h2>' +
      '<p>Customer support: <a href="mailto:' + esc(email) + '">' + esc(email) + '</a></p>' +
      '<p>WhatsApp support: the shop owner will answer on WhatsApp.</p>' +
      '</div>';
  }

  // ==================================================================
  // views: Auth (login / register / OTP)
  // ==================================================================

  function renderAuth() {
    if (S.otpPhone) return renderOtpForm();
    if (S.authMode === 'register') return renderRegisterForm();
    return renderLoginForm();
  }

  function renderLoginForm() {
    return '<div class="auth-wrap">' +
      '<div class="card"><h2>Log in</h2>' +
      '<form class="form" data-submit="login" novalidate>' +
      '<div class="field"><label>Phone number</label><input type="tel" name="phone" required></div>' +
      '<div class="field"><label>Password</label><input type="password" name="password" required></div>' +
      '<button class="btn btn-block" type="submit">Log in</button>' +
      '</form>' +
      '<p class="auth-switch"><a href="#" data-auth-switch="register">I am new â€” create an account</a></p>' +
      '</div></div>';
  }

  function renderRegisterForm() {
    return '<div class="auth-wrap">' +
      '<div class="card"><h2>Sign up</h2>' +
      '<form class="form" data-submit="register" novalidate>' +
      '<div class="field"><label>Full name</label><input type="text" name="name" required></div>' +
      '<div class="field"><label>Phone number</label><input type="tel" name="phone" required></div>' +
      '<div class="field"><label>Password</label><input type="password" name="password" required></div>' +
      '<div class="field"><label>Transaction PIN (4 digits â€” required for purchases of â‚¦10,000 or more)</label><input type="password" name="pin" maxlength="4" inputmode="numeric" required></div>' +
      '<button class="btn btn-block" type="submit">Sign up</button>' +
      '</form>' +
      '</div></div>';
  }

  function renderOtpForm() {
    return '<div class="auth-wrap">' +
      '<div class="card"><h2>New device</h2>' +
      '<p class="form-note">This is a new device. Enter the code sent to your phone/email.</p>' +
      '<form class="form" data-submit="otp" novalidate>' +
      '<div class="field"><label>Code</label><input type="text" name="code" inputmode="numeric" required></div>' +
      '<button class="btn btn-block" type="submit">Verify code</button>' +
      '</form>' +
      '</div></div>';
  }

  // ==================================================================
  // form handlers
  // ==================================================================

  const FORMS = {
    'login': loginHandler,
    'register': registerHandler,
    'otp': otpHandler,
    'shop-data': shopDataHandler,
    'shop-airtime': shopAirtimeHandler,
    'shop-electrical': shopElectricalHandler,
    'shop-cable': shopCableHandler,
    'giftcard': giftcardHandler,
    'fund': fundHandler,
    'withdraw': withdrawHandler,
    'setpin': setPinHandler,
  };

  function requireCustomerOrPrompt(what) {
    // what is the visitor prompt shown when someone tries to access it.
    if (!isCustomer()) {
      toast(what, 'err');
      return false;
    }
    return true;
  }

  async function loginHandler(form) {
    const phone = (form.phone.value || '').trim();
    const password = form.password.value || '';
    if (!phone || !password) {
      toast('Enter your phone number and password.', 'err');
      return;
    }
    try {
      const res = await api('POST', '/api/login', { phone, password, deviceId: ensureDeviceId() });
      if (res && res.needsOtp) {
        S.otpPhone = res.phone || phone;
        S.authMode = 'login';
        renderView('auth');
        return;
      }
      S.me = res.me;
      await loadOverview();
      renderChrome();
      nav('home');
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function registerHandler(form) {
    const name = (form.name.value || '').trim();
    const phone = (form.phone.value || '').trim();
    const password = form.password.value || '';
    const pin = (form.pin.value || '').trim();
    if (name.length < 2 || name.length > 80) {
      toast('Enter your full name (2 to 80 characters).', 'err');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      toast('Your transaction PIN must be exactly 4 digits.', 'err');
      return;
    }
    try {
      const res = await api('POST', '/api/register', { name, phone, password, pin, deviceId: ensureDeviceId() });
      S.me = res.me;
      await loadOverview();
      renderChrome();
      nav('home');
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function otpHandler(form) {
    const code = (form.code.value || '').trim();
    if (!/^\d{6}$/.test(code)) {
      toast('Enter the 6-digit code from your phone/email.', 'err');
      return;
    }
    if (!S.otpPhone) {
      toast('No login code is pending. Please try to log in again.', 'err');
      return;
    }
    try {
      const res = await api('POST', '/api/login/verify', { phone: S.otpPhone, code });
      S.me = res.me;
      S.otpPhone = null;
      await loadOverview();
      renderChrome();
      nav('home');
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function shopDataHandler(form) {
    if (!requireCustomerOrPrompt('Sign up to pay.')) return;
    const network = form.network.value;
    const planId = form.planId.value;
    const phone = (form.phone.value || '').trim();
    if (!network || !planId || !phone) {
      toast('Choose a network, a data plan and a phone number.', 'err');
      return;
    }
    const plan = findPlan(planId);
    if (!plan || plan.network !== network) {
      toast('Choose a data plan for the selected network.', 'err');
      return;
    }
    const total = plan.priceNaira;
    let pin = null;
    if (total >= 10000) {
      pin = (form.pin && form.pin.value || '').trim();
      if (!/^\d{4}$/.test(pin)) {
        toast('Enter your 4-digit transaction PIN to continue.', 'err');
        return;
      }
    }
    try {
      const res = await api('POST', '/api/purchase/data', { network, planId, phone, pin });
      toast(res.message || 'Data order placed.');
      await loadOverview();
      renderChrome();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function shopAirtimeHandler(form) {
    if (!requireCustomerOrPrompt('Sign up to pay.')) return;
    const network = form.network.value;
    const amount = Number(form.amountNaira.value);
    const phone = (form.phone.value || '').trim();
    if (!network || !amount || !phone) {
      toast('Choose a network, an amount and a phone number.', 'err');
      return;
    }
    try {
      const res = await api('POST', '/api/purchase/airtime', { network, amountNaira: amount, phone });
      toast(res.message || 'Airtime order placed.');
      await loadOverview();
      renderChrome();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function shopElectricalHandler(form) {
    if (!requireCustomerOrPrompt('Sign up to pay.')) return;
    const disco = form.disco.value;
    const amount = Number(form.amountNaira.value);
    const meter = (form.meterNumber.value || '').replace(/\D/g, '');
    if (!disco || !amount || !meter) {
      toast('Choose a disco, an amount and a meter number.', 'err');
      return;
    }
    if (!/^\d{6,15}$/.test(meter)) {
      toast('Enter a valid meter number (6 to 15 digits).', 'err');
      return;
    }
    let pin = null;
    if (amount >= 10000) {
      pin = (form.pin && form.pin.value || '').trim();
      if (!/^\d{4}$/.test(pin)) {
        toast('Enter your 4-digit transaction PIN to continue.', 'err');
        return;
      }
    }
    try {
      const res = await api('POST', '/api/purchase/electricity', { disco, amountNaira: amount, meterNumber: meter, pin });
      toast(res.message || 'Electricity order placed.');
      await loadOverview();
      renderChrome();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function shopCableHandler(form) {
    if (!requireCustomerOrPrompt('Sign up to pay.')) return;
    const provider = form.provider.value;
    const packageId = form.packageId.value;
    const smartcard = (form.smartcardNumber.value || '').replace(/\D/g, '');
    if (!provider || !packageId || !smartcard) {
      toast('Choose a provider, a package and a smartcard / IUC number.', 'err');
      return;
    }
    if (!/^\d{6,15}$/.test(smartcard)) {
      toast('Enter a valid smartcard / IUC number (6 to 15 digits).', 'err');
      return;
    }
    const pkg = findCablePackage(packageId);
    if (!pkg || pkg.provider !== provider) {
      toast('Choose a package for the selected provider.', 'err');
      return;
    }
    const total = pkg.priceNaira;
    let pin = null;
    if (total >= 10000) {
      pin = (form.pin && form.pin.value || '').trim();
      if (!/^\d{4}$/.test(pin)) {
        toast('Enter your 4-digit transaction PIN to continue.', 'err');
        return;
      }
    }
    try {
      const res = await api('POST', '/api/purchase/cable', { provider, packageId, smartcardNumber: smartcard, pin });
      toast(res.message || 'Cable TV order placed.');
      await loadOverview();
      renderChrome();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('Could not read the file.'));
      r.readAsDataURL(file);
    });
  }

  async function giftcardHandler(form) {
    if (!requireCustomerOrPrompt('Sign up to sell your card.')) return;
    const brand = form.brand.value;
    const country = form.country.value;
    const faceValue = Number(form.faceValue.value);
    const quantity = Number(form.quantity.value) || 1;
    if (!brand || !country) {
      toast('Choose a brand and a country.', 'err');
      return;
    }
    if (!Number.isInteger(faceValue) || faceValue < 1 || faceValue > 500) {
      toast('Enter the card amount (a whole number from 1 to 500).', 'err');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      toast('Quantity must be a whole number from 1 to 100.', 'err');
      return;
    }
    let payload;
    if (form.sellMode.value === 'code') {
      const code = (form.cardCode.value || '').trim();
      const rules = GIFT_CODE_RULES[brand];
      if (!code) {
        toast('Enter the card code.', 'err');
        return;
      }
      if (rules && code.length !== rules.len) {
        toast('The card code for ' + brand + ' must be ' + rules.len + ' characters.', 'err');
        return;
      }
      if (rules && rules.prefix && !code.startsWith(rules.prefix)) {
        toast(brand + ' card codes must start with ' + rules.prefix + '.', 'err');
        return;
      }
      payload = { brand, country, faceValue, quantity, cardCode: code };
    } else {
      const f = form.photo.files && form.photo.files[0];
      if (!f) {
        toast('Enter the card code or upload a photo of the card.', 'err');
        return;
      }
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) {
        toast('The card photo must be a PNG, JPEG or WebP image.', 'err');
        return;
      }
      if (f.size > 1.5 * 1024 * 1024) {
        toast('The card photo is too large. Use an image under 1.5 MB.', 'err');
        return;
      }
      const dataUrl = await readFileAsDataURL(f);
      payload = { brand, country, faceValue, quantity, image: dataUrl };
    }
    try {
      const res = await api('POST', '/api/giftcards', payload);
      toast(res.message || 'Gift card sale submitted.');
      await loadOverview();
      renderChrome();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function fundHandler(form) {
    if (!isCustomer()) {
      toast('Sign up to pay.', 'err');
      return;
    }
    const amount = Number(form.amountNaira.value);
    const method = form.method.value;
    if (!Number.isInteger(amount) || amount < 50 || amount > 1000000) {
      toast('Enter a whole amount of at least â‚¦50 and at most â‚¦1,000,000.', 'err');
      return;
    }
    if (!['Paystack', 'Flutterwave', 'Monnify'].includes(method)) {
      toast('Choose a payment provider (Paystack, Flutterwave or Monnify).', 'err');
      return;
    }
    try {
      const res = await api('POST', '/api/funding', { amountNaira: amount, method });
      toast(res.message || 'Funding request sent.');
      await loadOverview();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function withdrawHandler(form) {
    if (!isCustomer()) {
      toast('Sign up to see your buysâ€¦', 'err');
      return;
    }
    const amount = Number(form.amountNaira.value);
    if (!Number.isInteger(amount) || amount < 1) {
      toast('Enter a whole amount above 0.', 'err');
      return;
    }
    try {
      const res = await api('POST', '/api/withdrawals', { amountNaira: amount });
      toast(res.message || 'Withdrawal request submitted.');
      await loadOverview();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function setPinHandler(form) {
    if (!isCustomer()) {
      toast('Sign up to see your buysâ€¦', 'err');
      return;
    }
    const newPin = (form.newPin.value || '').trim();
    const confirmPin = (form.confirmPin.value || '').trim();
    if (!/^\d{4}$/.test(newPin)) {
      toast('Your transaction PIN must be exactly 4 digits.', 'err');
      return;
    }
    if (newPin !== confirmPin) {
      toast('The two PINs do not match.', 'err');
      return;
    }
    const body = { newPin: newPin, confirmPin: confirmPin };
    if (form.currentPin) body.currentPin = (form.currentPin.value || '').trim();
    try {
      const res = await api('POST', '/api/me/pin', body);
      toast(res.message || 'Transaction PIN saved.');
      if (S.me && S.me.account) S.me.account.hasPin = true;
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  // ==================================================================
  // event delegation
  // ==================================================================

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;

    // Bottom nav / service tiles / "Buy again" buttons.
    const navBtn = t.closest('[data-nav]');
    if (navBtn && !navBtn.disabled) {
      e.preventDefault();
      if (navBtn.dataset.nav === 'shop' && navBtn.dataset.tab) S.shopTab = navBtn.dataset.tab;
      nav(navBtn.dataset.nav);
      return;
    }

    // Shop sub-tabs.
    const tabBtn = t.closest('[data-tab]');
    if (tabBtn) {
      e.preventDefault();
      S.shopTab = tabBtn.dataset.tab;
      nav('shop');
      return;
    }

    // Header auth buttons (Sign up / Log in).
    const authBtn = t.closest('[data-auth]');
    if (authBtn) {
      e.preventDefault();
      S.authMode = authBtn.dataset.auth === 'signup' ? 'register' : 'login';
      S.otpPhone = null;
      nav('auth');
      return;
    }

    // Auth switch link ("I am new â€” create an account").
    const switchBtn = t.closest('[data-auth-switch]');
    if (switchBtn) {
      e.preventDefault();
      S.authMode = switchBtn.dataset.authSwitch || 'register';
      S.otpPhone = null;
      nav('auth');
      return;
    }

    // Actions: theme toggle, sign out, WhatsApp button.
    const act = t.closest('[data-action]');
    if (act) {
      e.preventDefault();
      const a = act.dataset.action;
      if (a === 'theme') { toggleTheme(); renderChrome(); }
      else if (a === 'signout') { signOut(); }
      else if (a === 'whatsapp') { nav('support'); }
      return;
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    e.preventDefault();
    const h = FORMS[form.dataset.submit];
    if (!h) return;
    const p = h(form);
    if (p && typeof p.then === 'function') p.catch(() => { /* handlers already toast */ });
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    const form = t.closest('form');
    if (!form || !form.dataset.submit) return;
    switch (form.dataset.submit) {
      case 'shop-data': refreshDataForm(form); break;
      case 'shop-airtime': refreshAmountForm(form); break;
      case 'shop-electrical': refreshAmountForm(form); break;
      case 'shop-cable': refreshCableForm(form); break;
      case 'giftcard': refreshGiftForm(form); break;
      default: break;
    }
  });

  // ==================================================================
  // init
  // ==================================================================

  function init() {
    try { applyTheme('dark'); } catch (e) { /* ignore */ }
    boot();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
