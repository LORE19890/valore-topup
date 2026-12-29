/* Valore Top Up — Home, Auth and Wallet views */
(function (V) {
  'use strict';
  const { $, $$, esc, icon, fmtKobo, naira0, fmtDate, fmtShort, state } = V;

  function signInPrompt(title, text) {
    return `<div class="auth-wrap"><div class="card center">
      <div class="empty" style="border:0;padding:10px 0">
        <div class="big-ico">${icon('lock')}</div>
        <b>${esc(title)}</b>
        <p class="small">${esc(text)}</p>
      </div>
      <div class="row" style="justify-content:center;flex-wrap:wrap">
        <button class="btn" type="button" data-auth="login">Log in</button>
        <button class="btn btn-ghost" type="button" data-auth="signup">Create a free account</button>
      </div>
    </div></div>`;
  }
  V.signInPrompt = signInPrompt;

  /* ================================================================== */
  /* HOME                                                                */
  /* ================================================================== */
  V.views.home = function (el) {
    const b = state.boot;
    const c = b.catalog;
    const a = V.acct();
    const countries = Object.keys(b.giftCountries).length;
    const minData = Math.min(...c.plans.map((p) => p.priceNaira));
    const minCable = Math.min(...c.cablePackages.map((p) => p.priceNaira));
    const minAirtime = Math.min(...Object.values(b.networkLimits).map((l) => l.min));

    const hero = `<section class="hero">
      <div class="eyebrow">${icon('shield')} ${a ? 'Welcome back, ' + esc(a.name) : 'Valore Top Up · Nigeria'}</div>
      <h1>${a ? 'Your wallet, <em>bills &amp; top-ups</em> in one place.' : 'Airtime, data, bills &amp; gift cards — <em>one wallet.</em>'}</h1>
      <p class="lead">${a
        ? 'Buy airtime and data, pay electricity and TV bills, or sell gift cards for naira — all paid from your Valore wallet.'
        : 'Create a free account, add money to your wallet by bank transfer, then shop at clear prices. You can also sell gift cards for naira paid into your wallet.'}</p>
      <div class="hero-actions">
        ${a
          ? `<button class="btn btn-lg" type="button" data-nav="shop">${icon('shop')} Open the shop</button>
             <button class="btn btn-lg hero-ghost" type="button" data-nav="wallet">${icon('wallet')} Add money</button>`
          : `<button class="btn btn-lg" type="button" data-auth="signup">${icon('user')} Create free account</button>
             <button class="btn btn-lg hero-ghost" type="button" data-nav="shop">See prices</button>`}
      </div>
      <div class="hero-stats">
        <div><b>${c.networks.length}</b><span>Mobile networks</span></div>
        <div><b>${c.plans.length}</b><span>Data plans</span></div>
        <div><b>${c.discos.length}</b><span>Electricity companies</span></div>
        <div><b>${c.cablePackages.length}</b><span>Cable packages</span></div>
        <div><b>${countries}</b><span>Gift-card countries</span></div>
      </div>
    </section>`;

    let memberArea = '';
    const o = state.overview;
    if (a) {
      const txs = (o && o.transactions) || [];
      memberArea = `<div class="card flat mt-3">
        <div class="row between wrap">
          <div>
            <div class="small muted">Wallet balance</div>
            <div style="font-family:var(--font-display);font-size:1.7rem;font-weight:700" class="gold-text">${esc(fmtKobo(a.balanceKobo))}</div>
            <div class="small muted">${esc(a.name)} · Customer No. ${a.customerNumber} · ${esc(a.state)}</div>
          </div>
          <div class="quick-grid grow" style="max-width:640px">
            <button class="quick" type="button" data-nav="wallet"><span>${icon('plus')}</span>Add money</button>
            <button class="quick" type="button" data-nav="shop" data-tab="airtime">${icon('phone')} Buy airtime</button>
            <button class="quick" type="button" data-nav="shop" data-tab="data">${icon('wifi')} Buy data</button>
            <button class="quick" type="button" data-nav="history">${icon('history')} My history</button>
          </div>
        </div>
      </div>
      ${txs.length ? `<div class="section-head"><div><h2>Recent activity</h2><p>Your latest wallet movements and orders.</p></div><button class="btn btn-sm btn-ghost" type="button" data-nav="history">View all</button></div>
        <div>${txs.slice(0, 3).map((t) => V.txCard(t, { again: false })).join('')}</div>` : ''}`;
    }

    const services = [
      { tab: 'airtime', ico: 'phone', title: 'Airtime', desc: 'Instant top-ups for MTN, Glo, Airtel and 9mobile.', from: 'from ' + naira0(minAirtime) },
      { tab: 'data', ico: 'wifi', title: 'Data', desc: c.plans.length + ' plans across all four networks, 30-day validity.', from: 'from ' + naira0(minData) },
      { tab: 'electricity', ico: 'bolt', title: 'Electricity', desc: c.discos.length + ' distribution companies. The service fee is shown before you pay.', from: 'tokens from ' + naira0(500) },
      { tab: 'cable', ico: 'tv', title: 'Cable TV', desc: 'Renew DSTV, GOtv and Startimes packages in a few taps.', from: 'from ' + naira0(minCable) },
      { tab: 'giftcard', ico: 'gift', title: 'Gift cards', desc: 'Sell Apple, Amazon, Steam, Google Play and more for naira.', from: countries + ' countries' },
    ];

    el.innerHTML = `${hero}${memberArea}
      <div class="section-head"><div><h2>Everything in one wallet</h2><p>Pick a service to see prices or start an order.</p></div></div>
      <div class="svc-grid">
        ${services.map((s) => `<button class="svc" type="button" data-nav="shop" data-tab="${s.tab}">
          <span class="svc-ico">${icon(s.ico)}</span>
          <h3>${esc(s.title)}</h3>
          <p>${esc(s.desc)}</p>
          <span class="from">${esc(s.from)}</span>
        </button>`).join('')}
      </div>
      <div class="section-head"><div><h2>Today's prices</h2><p>Clear prices, no hidden charges — the electricity service fee is shown before you pay.</p></div></div>
      <div class="price-grid">${V.catalogDetails()}</div>`;
  };

  /* ================================================================== */
  /* AUTH (login / signup / reset)                                       */
  /* ================================================================== */
  function loginHTML() {
    return `<div class="auth-wrap"><div class="card">
      <h1>Welcome back</h1>
      <p class="muted mt-1">Sign in to open your wallet and the shop.</p>
      ${state.authMsg ? `<div class="alert alert-ok mt-2" role="status">${esc(state.authMsg)}</div>` : ''}
      <div id="auth-error" class="mt-2"></div>
      <form id="login-form" class="stack mt-2" novalidate>
        <div class="field"><label for="login-email">Email address</label><input id="login-email" name="email" class="input" type="email" autocomplete="username" placeholder="you@example.com" required></div>
        <div class="field">
          <div class="row between"><label for="login-password">Password</label><button type="button" class="btn-link small" id="to-reset">Forgot password?</button></div>
          <input id="login-password" name="password" class="input" type="password" autocomplete="current-password" placeholder="Your password" required>
        </div>
        <button class="btn btn-lg btn-block" type="submit">Sign in</button>
      </form>
      <p class="center small mt-3">New to Valore? <button type="button" class="btn-link" data-auth="signup">Create a free account</button></p>
      <p class="center small muted mt-1"><button type="button" class="btn-link" data-nav="shop">Browse prices without signing in</button></p>
      <p class="center small muted mt-1">Shop owner? <a href="/admin">Open the admin console</a></p>
    </div></div>`;
  }

  function signupHTML() {
    const b = state.boot;
    return `<div class="auth-wrap wide"><div class="card">
      <h1>Create your account</h1>
      <p class="muted mt-1">Free, and it takes under a minute. Confirm you are 18 or older and your account opens straight away.</p>
      <div id="auth-error" class="mt-2"></div>
      <form id="signup-form" class="form-grid mt-2" novalidate>
        <div class="field span2"><label for="reg-name">Full name</label><input id="reg-name" name="name" class="input" autocomplete="name" placeholder="e.g. Ada Obi" maxlength="80" required></div>
        <div class="field"><label for="reg-email">Email address</label><input id="reg-email" name="email" class="input" type="email" autocomplete="email" placeholder="you@example.com" maxlength="120" required></div>
        <div class="field"><label for="reg-phone">Phone number</label><input id="reg-phone" name="phone" class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="0803 123 4567" required></div>
        <div class="field"><label for="reg-state">State</label><select id="reg-state" name="state" class="input" required><option value="">Choose your state</option>${b.areas.states.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></div>
        <div class="field"><label for="reg-lga">Local government area</label><select id="reg-lga" name="lga" class="input" required><option value="">Choose your state first</option></select></div>
        <div class="field"><label for="reg-password">Password</label><input id="reg-password" name="password" class="input" type="password" autocomplete="new-password" placeholder="At least 6 characters" required></div>
        <div class="field"><label for="reg-confirm">Confirm password</label><input id="reg-confirm" name="confirm" class="input" type="password" autocomplete="new-password" placeholder="Type it again" required></div>
        <label class="check span2"><input type="checkbox" id="reg-age-confirm"><span>I am 18 years or older and I accept that this shop is for adults only.</span></label>
        <div class="span2"><button class="btn btn-lg btn-block" type="submit">Create account</button></div>
      </form>
      <p class="center small mt-3">Already have an account? <button type="button" class="btn-link" data-auth="login">Log in</button></p>
    </div></div>`;
  }

  function resetHTML() {
    return `<div class="auth-wrap"><div class="card">
      <h1>Reset your password</h1>
      <p class="muted mt-1">Enter the email address and phone number you registered with, then choose a new password.</p>
      <div id="auth-error" class="mt-2"></div>
      <form id="reset-form" class="stack mt-2" novalidate>
        <div class="field"><label for="reset-email">Email address used at registration</label><input id="reset-email" class="input" type="email" autocomplete="username" placeholder="you@example.com" required></div>
        <div class="field"><label for="reset-phone">Phone number used at registration</label><input id="reset-phone" class="input" type="tel" inputmode="tel" placeholder="0803 123 4567" required></div>
        <div class="field"><label for="reset-new-password">New password</label><input id="reset-new-password" class="input" type="password" autocomplete="new-password" placeholder="At least 6 characters" required></div>
        <div class="field"><label for="reset-confirm">Type the new password again</label><input id="reset-confirm" class="input" type="password" autocomplete="new-password" placeholder="Repeat the new password" required></div>
        <div class="alert alert-info small">For your safety, only reset the password if this is your own account. Resetting signs out every device on the account.</div>
        <button class="btn btn-lg btn-block" type="submit">Reset password</button>
      </form>
      <p class="center small mt-3"><button type="button" class="btn-link" data-auth="login">Back to sign in</button></p>
    </div></div>`;
  }

  function bindLogin() {
    const form = $('#login-form');
    if (!form) return;
    const btn = form.querySelector('button[type=submit]');
    const toReset = $('#to-reset');
    if (toReset) toReset.addEventListener('click', () => { state.authMode = 'reset'; state.authMsg = ''; V.render(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      V.showError('#auth-error', '');
      const email = $('#login-email').value.trim();
      const password = $('#login-password').value;
      if (!V.validEmail(email)) return V.showError('#auth-error', 'Enter a valid email address.');
      if (!password) return V.showError('#auth-error', 'Enter your password.');
      V.setBusy(btn, true, 'Signing in…');
      try {
        const res = await V.api('POST', '/api/login', { email, password });
        state.me = res.me;
        state.overview = null;
        state.messages = null;
        state.authMsg = '';
        await V.loadOverview();
        V.toast('Signed in — welcome back!', 'ok');
        const dest = state.returnView || 'home';
        state.returnView = null;
        V.nav(dest);
      } catch (err) {
        V.showError('#auth-error', err.message);
        V.setBusy(btn, false);
      }
    });
  }

  function bindSignup() {
    const form = $('#signup-form');
    if (!form) return;
    const b = state.boot;
    const stateSel = $('#reg-state');
    const lgaSel = $('#reg-lga');
    stateSel.addEventListener('change', () => {
      const list = b.areas.lgasByState[stateSel.value] || [];
      lgaSel.innerHTML = list.length
        ? `<option value="">Choose your local government area</option>` + list.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('')
        : `<option value="">Choose your state first</option>`;
    });
    const btn = form.querySelector('button[type=submit]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      V.showError('#auth-error', '');
      const name = $('#reg-name').value.trim();
      const email = $('#reg-email').value.trim();
      const phone = $('#reg-phone').value.trim();
      const stateName = stateSel.value;
      const lga = lgaSel.value;
      const password = $('#reg-password').value;
      const confirm = $('#reg-confirm').value;
      if (name.length < 2) return V.showError('#auth-error', 'Enter your full name (2 to 80 characters).');
      if (!V.validEmail(email)) return V.showError('#auth-error', 'Enter a valid email address.');
      if (!V.validNgPhone(phone)) return V.showError('#auth-error', 'Enter a valid Nigerian phone number, e.g. 0803 123 4567 or +234 803 123 4567.');
      if (!stateName) return V.showError('#auth-error', 'Choose your state.');
      if (!lga) return V.showError('#auth-error', 'Choose your local government area.');
      if (password.length < 6) return V.showError('#auth-error', 'Use a password of at least 6 characters.');
      if (password !== confirm) return V.showError('#auth-error', 'The two passwords do not match.');
      if (!$('#reg-age-confirm').checked) return V.showError('#auth-error', 'Please confirm that you are 18 years or older to register.');
      V.setBusy(btn, true, 'Creating account…');
      try {
        const res = await V.api('POST', '/api/register', { name, email, phone, state: stateName, lga, password, confirmAge: true });
        if (res.me) {
          state.me = res.me;
          state.overview = null;
          state.messages = null;
          await V.loadOverview();
          V.toast(res.message || 'Welcome to Valore!', 'ok');
          V.nav('home');
        } else {
          state.authMode = 'login';
          state.authMsg = res.message || 'Registration saved. You can sign in once the owner approves your account.';
          V.render();
        }
      } catch (err) {
        V.showError('#auth-error', err.message);
        V.setBusy(btn, false);
      }
    });
  }

  function bindReset() {
    const form = $('#reset-form');
    if (!form) return;
    const btn = form.querySelector('button[type=submit]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      V.showError('#auth-error', '');
      const email = $('#reset-email').value.trim();
      const phone = $('#reset-phone').value.trim();
      const newPassword = $('#reset-new-password').value;
      const confirm = $('#reset-confirm').value;
      if (!V.validEmail(email)) return V.showError('#auth-error', 'Enter a valid email address.');
      if (!V.validNgPhone(phone)) return V.showError('#auth-error', 'Enter the valid Nigerian phone number you registered with.');
      if (newPassword.length < 6) return V.showError('#auth-error', 'Use a new password of at least 6 characters.');
      if (newPassword !== confirm) return V.showError('#auth-error', 'The two passwords do not match.');
      V.setBusy(btn, true, 'Resetting…');
      try {
        const res = await V.api('POST', '/api/reset-password', { email, phone, newPassword });
        state.authMode = 'login';
        state.authMsg = res.message || 'Your password has been reset. Sign in with your new password.';
        V.toast('Password reset — sign in with your new password.', 'ok');
        V.render();
      } catch (err) {
        V.showError('#auth-error', err.message);
        V.setBusy(btn, false);
      }
    });
  }

  V.views.auth = function (el) {
    if (V.isCustomer()) { V.nav('home'); return; }
    if (state.authMode === 'signup') { el.innerHTML = signupHTML(); bindSignup(); }
    else if (state.authMode === 'reset') { el.innerHTML = resetHTML(); bindReset(); }
    else { el.innerHTML = loginHTML(); bindLogin(); }
  };

  /* ================================================================== */
  /* WALLET                                                              */
  /* ================================================================== */
  function bankBox(fund) {
    const s = fund.settings || state.boot.settings;
    const f = fund.funding;
    return `<div class="bank-box" id="bank-box">
      <div class="row between">
        <span class="label">Transfer exactly</span>
        <b class="gold-text" style="font-family:var(--font-display);font-size:1.3rem">${esc(fmtKobo(f.amountKobo))}</b>
      </div>
      <div class="kv mt-1"><span class="k">Bank</span><span class="v">${esc(s.bankName)}</span></div>
      <div class="kv"><span class="k">Account name</span><span class="v">${esc(s.accountName)}</span></div>
      <div class="kv"><span class="k">Account number</span><span class="v"><span class="mono">${esc(s.accountNumber)}</span><button type="button" class="copy-btn" data-copy="${esc(s.accountNumber)}">Copy</button></span></div>
      <div class="kv"><span class="k">Reference</span><span class="v"><span class="mono">${esc(f.ref)}</span><button type="button" class="copy-btn" data-copy="${esc(f.ref)}">Copy</button></span></div>
      <p class="small muted mt-1">Put the reference in your transfer narration so the owner can match your payment. Your wallet is credited as soon as the owner confirms the transfer.</p>
    </div>`;
  }

  function bandBadge(status) {
    return `<span class="badge ${esc(status)}">${esc(V.statusText(status))}</span>`;
  }

  V.views.wallet = function (el) {
    const a = V.acct();
    if (!a) { el.innerHTML = signInPrompt('Sign in to open your wallet', 'Your wallet balance, top-ups, promo codes and transaction PIN live here.'); return; }
    const o = state.overview || { transactions: [], funding: [] };
    const fund = state.fundingResult;
    const pending = o.funding || [];
    const s = state.boot.settings;

    const fundingRows = pending.length
      ? pending.map((f) => `<div class="mini-row">
          <div class="mini-ico">${icon('bank')}</div>
          <div class="grow"><div class="t">Bank transfer · ${esc(f.ref)}</div><div class="s">${esc(fmtDate(f.createdAt))}</div></div>
          <div class="right"><div class="strong">${esc(fmtKobo(f.amountKobo))}</div>${bandBadge(f.status)}</div>
        </div>`).join('')
      : `<p class="small muted">No bank-transfer requests yet. They will show here while waiting for the owner to confirm them.</p>`;

    const pinCard = a.hasPin
      ? `<div class="card">
          <div class="card-title"><h3>Transaction PIN</h3><span class="badge delivered">On</span></div>
          <p class="small muted">Your PIN is asked for at every purchase. It is stored securely (hashed) and never shown again.</p>
          <details class="inline-edit">
            <summary>Change PIN</summary>
            <form id="pin-change" class="stack mt-2" novalidate>
              <div class="field"><label for="pin-current">Current PIN</label><input id="pin-current" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 digits"></div>
              <div class="field"><label for="pin-new">New PIN</label><input id="pin-new" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 digits"></div>
              <div class="field"><label for="pin-confirm">Confirm new PIN</label><input id="pin-confirm" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 digits"></div>
              <div id="pin-error"></div>
              <button class="btn" type="submit">Save new PIN</button>
            </form>
          </details>
        </div>`
      : `<div class="card">
          <div class="card-title"><h3>Transaction PIN</h3><span class="badge neutral">Not set</span></div>
          <p class="small muted">Protect your wallet: set a 4-digit PIN that will be asked for at every purchase. Avoid obvious PINs like 1234, 0000 or 1111.</p>
          <form id="pin-new-form" class="stack mt-2" novalidate>
            <div class="form-grid">
              <div class="field"><label for="pin-new">New PIN</label><input id="pin-new" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 digits"></div>
              <div class="field"><label for="pin-confirm">Confirm PIN</label><input id="pin-confirm" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 digits"></div>
            </div>
            <div id="pin-error"></div>
            <button class="btn" type="submit">${icon('lock')} Save transaction PIN</button>
          </form>
        </div>`;

    el.innerHTML = `<h1>Wallet</h1>
      <p class="muted">Add money, redeem promo codes and manage your purchase PIN.</p>
      <div class="wallet-grid mt-3">
        <div class="stack">
          <div class="balance-card">
            <div class="lbl">Wallet balance</div>
            <div class="amt">${esc(fmtKobo(a.balanceKobo))}</div>
            <div class="who"><b>${esc(a.name)}</b> · Customer No. ${a.customerNumber} · ${esc(a.email)}</div>
          </div>

          <div class="card">
            <div class="card-title"><h3>Add money</h3><span class="badge info">Bank transfer</span></div>
            ${fund ? bankBox(fund) : ''}
            <form id="fund-form" class="stack mt-2" novalidate>
              <div class="field">
                <label for="fund-amount">Amount to add (₦)</label>
                <div class="input-group"><span class="prefix">₦</span><input id="fund-amount" class="input" type="number" inputmode="numeric" min="100" step="50" placeholder="5000" required></div>
                <span class="hint">Minimum ₦100, maximum ₦1,000,000 per transfer. Whole naira amounts only.</span>
              </div>
              <div>
                <span class="label">Pay with</span>
                <div class="chips mt-1">
                  <button type="button" class="chip active" aria-pressed="true">Bank transfer</button>
                  <button type="button" class="chip" disabled title="Card payments are not connected yet — use bank transfer.">Card · coming soon</button>
                  <button type="button" class="chip" disabled title="USSD is not connected yet — use bank transfer.">USSD · coming soon</button>
                </div>
              </div>
              <div id="fund-error"></div>
              <button class="btn btn-block" type="submit">${icon('bank')} ${fund ? 'Get new transfer details' : 'Get transfer details'}</button>
            </form>
            <p class="small muted mt-2">How it works: request a transfer, send the exact amount to the account shown with your reference, and the owner credits your wallet once the transfer is confirmed. Card and USSD payments are not connected yet.</p>
          </div>

          <div class="card">
            <div class="card-title"><h3>Your top-up requests</h3>${pending.length ? `<span class="badge neutral">${pending.length}</span>` : ''}</div>
            ${fundingRows}
          </div>
        </div>

        <div class="stack">
          <div class="card">
            <div class="card-title"><h3>Promo code</h3><span class="badge info">Bonus</span></div>
            <p class="small muted">Have a promo code from the shop? Redeem it once and the bonus lands in your wallet straight away.</p>
            <form id="promo-form" class="row mt-2" novalidate style="align-items:stretch">
              <input id="promo-code" class="input grow" type="text" maxlength="20" placeholder="e.g. WELCOME10" autocapitalize="characters" autocomplete="off" aria-label="Promo code">
              <button class="btn" type="submit">Apply</button>
            </form>
            <div id="promo-error" class="mt-2"></div>
          </div>

          ${pinCard}

          <div class="card">
            <div class="card-title"><h3>Account details</h3></div>
            <div class="kv"><span class="k">Name</span><span class="v">${esc(a.name)}</span></div>
            <div class="kv"><span class="k">Customer no.</span><span class="v">${a.customerNumber}</span></div>
            <div class="kv"><span class="k">Email</span><span class="v">${esc(a.email)}</span></div>
            <div class="kv"><span class="k">Phone</span><span class="v">${esc(a.phone)}</span></div>
            <div class="kv"><span class="k">Location</span><span class="v">${esc(a.lga)}, ${esc(a.state)}</span></div>
            <div class="kv"><span class="k">Member since</span><span class="v">${esc(fmtDate(a.createdAt))}</span></div>
            <div class="kv"><span class="k">Support</span><span class="v"><a href="mailto:${esc(s.supportEmail)}">${esc(s.supportEmail)}</a></span></div>
          </div>
        </div>
      </div>`;

    /* ---- add money ---- */
    const fundForm = $('#fund-form');
    fundForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      V.showError('#fund-error', '');
      const amount = V.money($('#fund-amount').value);
      if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < 100) {
        return V.showError('#fund-error', 'Enter a whole naira amount of ₦100 or more.');
      }
      if (amount > 1000000) return V.showError('#fund-error', 'The most you can add in one transfer is ₦1,000,000. Split larger amounts.');
      const btn = fundForm.querySelector('button[type=submit]');
      V.setBusy(btn, true, 'Creating request…');
      try {
        const res = await V.api('POST', '/api/funding', { amountNaira: amount, method: 'Bank transfer' });
        state.fundingResult = res;
        await V.loadOverview();
        V.toast(res.message || 'Transfer request created.', 'ok');
        V.render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        V.showError('#fund-error', err.message);
        V.setBusy(btn, false);
      }
    });

    /* ---- promo ---- */
    const promoForm = $('#promo-form');
    promoForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      V.showError('#promo-error', '');
      const code = $('#promo-code').value.trim().toUpperCase();
      if (!code) return V.showError('#promo-error', 'Enter a promo code first.');
      const btn = promoForm.querySelector('button[type=submit]');
      V.setBusy(btn, true, 'Applying…');
      try {
        const res = await V.api('POST', '/api/me/promo', { code });
        V.updateAccount(res.account);
        await V.loadOverview();
        V.toast(res.message || 'Promo code applied.', 'ok');
        V.render();
      } catch (err) {
        V.showError('#promo-error', err.message);
        V.setBusy(btn, false);
      }
    });

    /* ---- PIN ---- */
    const pinForm = $('#pin-change') || $('#pin-new-form');
    if (pinForm) {
      pinForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        V.showError('#pin-error', '');
        const isChange = pinForm.id === 'pin-change';
        const currentPin = isChange ? $('#pin-current').value.trim() : '';
        const newPin = $('#pin-new').value.trim();
        const confirmPin = $('#pin-confirm').value.trim();
        if (isChange && !/^\d{4}$/.test(currentPin)) return V.showError('#pin-error', 'Enter your current 4-digit PIN.');
        if (!/^\d{4}$/.test(newPin)) return V.showError('#pin-error', 'Your new PIN must be exactly 4 digits.');
        if (newPin !== confirmPin) return V.showError('#pin-error', 'The two PINs do not match.');
        const btn = pinForm.querySelector('button[type=submit]');
        V.setBusy(btn, true, 'Saving…');
        try {
          const res = await V.api('POST', '/api/me/pin', { currentPin, newPin, confirmPin });
          if (res.account) V.updateAccount(res.account);
          await V.loadOverview();
          V.toast(res.message || 'PIN saved.', 'ok');
          V.render();
        } catch (err) {
          V.showError('#pin-error', err.message);
          V.setBusy(btn, false);
        }
      });
    }
  };
})(window.V);
