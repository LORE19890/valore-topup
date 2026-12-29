/* Valore Top Up — Shop view (airtime, data, electricity, cable TV, gift cards) */
(function (V) {
  'use strict';
  const { $, $$, esc, icon, fmtKobo, naira0, naira, state, money } = V;

  const CATS = [
    ['airtime', 'Airtime', 'phone'],
    ['data', 'Data', 'wifi'],
    ['electricity', 'Electricity', 'bolt'],
    ['cable', 'Cable TV', 'tv'],
    ['giftcard', 'Gift cards', 'gift'],
  ];
  const digits = (s) => String(s || '').replace(/\D/g, '');

  /* ------------------------------------------------------------------ */
  /* entry                                                               */
  /* ------------------------------------------------------------------ */
  V.views.shop = function (el) {
    const a = V.acct();
    const b = state.boot;
    const S = state.shop;
    const tab = state.shopTab;

    const seg = `<div class="seg mt-3" role="tablist" aria-label="Shop categories">
      ${CATS.map(([id, label, ico]) => `<button type="button" role="tab" aria-selected="${tab === id}" data-shop-tab="${id}">${icon(ico)} ${label}</button>`).join('')}
    </div>`;

    if (!a) {
      el.innerHTML = `<h1>Shop</h1><p class="muted">Browse today's prices. Sign in to place an order from your wallet.</p>
        ${seg}
        <div class="card mt-3">
          <div class="row between wrap">
            <div><b>${esc(V.CAT_LABELS[tab])} prices</b><p class="small muted">Create a free account to buy or sell gift cards.</p></div>
            <div class="row wrap"><button class="btn btn-sm" type="button" data-auth="login" data-return="shop">Log in</button><button class="btn btn-sm btn-ghost" type="button" data-auth="signup" data-return="shop">Sign up free</button></div>
          </div>
          <div class="rates-body mt-2">${V.catalogBody(tab)}</div>
        </div>`;
      bindTabs(el);
      return;
    }

    el.innerHTML = `<div class="row between wrap">
        <div><h1>Shop</h1><p class="muted">Pay from your wallet — airtime, data, bills, TV and gift cards.</p></div>
        <div class="card flat row" style="padding:10px 14px;gap:10px">
          <div><div class="tiny muted" style="letter-spacing:.1em;text-transform:uppercase;font-weight:700">Wallet</div><b class="gold-text">${esc(fmtKobo(a.balanceKobo))}</b></div>
          <button class="btn btn-sm btn-ghost" type="button" data-nav="wallet">Add money</button>
        </div>
      </div>
      ${seg}
      <div class="mt-3" id="shop-body"></div>`;

    bindTabs(el);
    const body = $('#shop-body');

    if (state.lastResult) {
      body.innerHTML = successPanel(state.lastResult);
      bindSuccess(body);
      return;
    }

    if (tab === 'airtime') buildAirtime(body, S, b);
    else if (tab === 'data') buildData(body, S, b);
    else if (tab === 'electricity') buildElectricity(body, S, b);
    else if (tab === 'cable') buildCable(body, S, b);
    else buildGift(body, S, b);
  };

  /* ------------------------------------------------------------------ */
  /* shared binders                                                      */
  /* ------------------------------------------------------------------ */
  function bindTabs(root) {
    $$('[data-shop-tab]', root).forEach((btn) => btn.addEventListener('click', () => {
      if (state.shopTab === btn.dataset.shopTab) return;
      state.shopTab = btn.dataset.shopTab;
      state.lastResult = null;
      state.shop.pin = '';
      V.render();
    }));
  }

  function successPanel(r) {
    const tx = r.transaction || {};
    const rows = V.detailRows(tx);
    return `<div class="card success-panel">
      <div class="row top">
        <div class="mini-ico" style="background:var(--ok-bg);color:var(--ok);width:46px;height:46px;flex:0 0 46px">${icon('check')}</div>
        <div class="grow">
          <div class="big">${esc(r.title)}</div>
          <p class="muted mt-1">${esc(r.message)}</p>
        </div>
      </div>
      ${tx.id ? `<div class="tx-details mt-3" style="border:1px solid var(--border);border-radius:14px;background:var(--bg-soft)">
        ${rows.map((x) => `<div><span class="dk">${esc(x[0])}</span>${esc(x[1])}</div>`).join('')}
      </div>` : ''}
      <div class="row wrap mt-3">
        ${tx.id ? `<button class="btn" type="button" data-shop-act="receipt">${icon('download')} Download receipt</button>` : ''}
        <button class="btn btn-ghost" type="button" data-shop-act="reset">${icon('plus')} Buy another</button>
        <button class="btn btn-ghost" type="button" data-nav="history">${icon('history')} View history</button>
      </div>
    </div>`;
  }

  function bindSuccess(root) {
    $$('[data-shop-act]', root).forEach((btn) => btn.addEventListener('click', () => {
      const act = btn.dataset.shopAct;
      if (act === 'receipt' && state.lastResult && state.lastResult.transaction) V.downloadReceipt(state.lastResult.transaction);
      if (act === 'reset') { state.lastResult = null; V.render(); }
    }));
  }

  /**
   * Wires the generic form machinery for one buy form.
   * cfg = { kind, endpoint, summary: () => html string, label: () => string, validate: () => ({error}|{body}) }
   */
  function wireForm(form, cfg) {
    const S = state.shop;
    const renderSummary = () => {
      const box = $('#sum-body');
      if (box) box.innerHTML = cfg.summary();
      const btn = $('#pay-btn');
      if (btn && !btn.dataset.label) btn.textContent = cfg.label();
    };
    renderSummary();

    form.addEventListener('input', (e) => {
      const el = e.target.closest('[data-bind]');
      if (el) {
        V.showError('#form-error', '');
        S[el.dataset.bind] = el.value;
        if (el.closest('#sum-body')) {
          const btn = $('#pay-btn');
          if (btn && !btn.dataset.label) btn.textContent = cfg.label();
          return;
        }
      }
      renderSummary();
    });
    form.addEventListener('change', (e) => {
      const el = e.target.closest('[data-bind]');
      if (!el) return;
      S[el.dataset.bind] = el.value;
      // Choosing a state picks the electricity company that serves it.
      if (el.id === 'elec-state') {
        const map = (state.boot && state.boot.stateDisco) || {};
        if (el.value && map[el.value]) S.disco = map[el.value];
        V.render();
        return;
      }
      // The gift-card form shows extra "type it in" fields when brand or country is "Other".
      if (el.id === 'gift-brand' || el.id === 'gift-region') { V.render(); return; }
      renderSummary();
    });

    // chips that set a value (network, presets, provider)
    $$('[data-set]', form).forEach((btn) => btn.addEventListener('click', () => {
      S[btn.dataset.set] = btn.dataset.value;
      if (btn.dataset.reset) S[btn.dataset.reset] = '';
      V.render();
    }));

    // radio cards (data plans, cable packages)
    $$('input[data-radio]', form).forEach((r) => r.addEventListener('change', () => {
      if (r.checked) { S[r.dataset.radio] = r.value; V.render(); }
    }));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      V.showError('#form-error', '');
      const v = cfg.validate();
      if (v.error) { V.showError('#form-error', v.error); return; }
      const btn = $('#pay-btn');
      V.setBusy(btn, true, cfg.busyText || 'Please wait…');
      try {
        const res = await V.api('POST', cfg.endpoint, v.body);
        if (res.account) V.updateAccount(res.account);
        state.lastResult = { kind: cfg.kind, title: v.title, message: res.message, transaction: res.transaction };
        S.pin = '';
        if (cfg.after) cfg.after();
        V.loadOverview().then(() => { if (state.view === 'shop' && !state.lastResult) V.render(); });
        V.render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        V.toast(v.title, 'ok');
      } catch (err) {
        V.showError('#form-error', err.message);
        V.setBusy(btn, false);
      }
    });
  }

  function shell({ formId, kind, left, summary, payLabel }) {
    return `<form id="buy-form" data-kind="${kind}" novalidate>
      <div class="buy-layout">
        <div class="card stack">${left}</div>
        <aside class="summary-box">
          <div class="tiny muted" style="letter-spacing:.12em;text-transform:uppercase;font-weight:700">Order summary</div>
          <div id="sum-body"></div>
          <div id="form-error" class="mt-2"></div>
          <button class="btn btn-lg btn-block mt-2" type="submit" id="pay-btn">${esc(payLabel)}</button>
        </aside>
      </div>
    </form>`;
  }

  const row = (k, v) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${v}</span></div>`;
  const pinValue = () => esc(state.shop.pin || '');

  function pinField() {
    const a = V.acct();
    if (!a.hasPin) {
      return `<p class="small muted mt-3">No transaction PIN set yet. You can add one in <button type="button" class="btn-link" data-nav="wallet">Wallet</button> for extra protection.</p>`;
    }
    return `<div class="field mt-3"><label for="tx-pin">Transaction PIN</label><input id="tx-pin" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4-digit PIN" data-bind="pin" value="${pinValue()}"></div>`;
  }

  function balanceHint(totalNaira) {
    const a = V.acct();
    if (!Number.isFinite(totalNaira) || totalNaira <= 0) return `<p class="small muted" style="margin-top:8px">Paid from your wallet (balance ${esc(fmtKobo(a.balanceKobo))}).</p>`;
    const need = Math.round(totalNaira * 100) - a.balanceKobo;
    if (need > 0) {
      return `<p class="small danger-text" style="margin-top:8px">Not enough wallet balance — you need ${esc(fmtKobo(need))} more. <button type="button" class="btn-link" data-nav="wallet">Add money</button></p>`;
    }
    return `<p class="small muted" style="margin-top:8px">Paid from your wallet (balance ${esc(fmtKobo(a.balanceKobo))}).</p>`;
  }

  function totalRow(amountText, totalHtml) {
    return `<div class="total"><span class="small muted" style="text-transform:uppercase;letter-spacing:.1em;font-weight:700">${esc(amountText)}</span><b>${totalHtml}</b></div>`;
  }

  /* ------------------------------------------------------------------ */
  /* AIRTIME                                                             */
  /* ------------------------------------------------------------------ */
  function buildAirtime(body, S, b) {
    if (!b.catalog.networks.includes(S.net)) S.net = b.catalog.networks[0];
    const net = S.net;
    const lim = b.networkLimits[net];
    const amount = money(S.amount);
    const amountOk = Number.isFinite(amount) && amount > 0;

    const left = `
      <div class="field">
        <span class="label">Network</span>
        <div class="chips" role="group" aria-label="Network">
          ${b.catalog.networks.map((n) => `<button type="button" class="chip" data-set="net" data-value="${esc(n)}" aria-pressed="${n === net}">${esc(n)}</button>`).join('')}
        </div>
      </div>
      <div class="form-grid">
        <div class="field"><label for="air-phone">Phone number</label><input id="air-phone" class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="0803 123 4567" value="${esc(S.phone)}" data-bind="phone"></div>
        <div class="field">
          <label for="air-amount">Amount (₦)</label>
          <div class="input-group"><span class="prefix">₦</span><input id="air-amount" class="input" type="number" inputmode="numeric" min="${lim.min}" max="${lim.max}" step="1" placeholder="${lim.min}" value="${esc(S.amount)}" data-bind="amount"></div>
          <span class="hint">${esc(net)} airtime runs from ${esc(naira0(lim.min))} to ${esc(naira0(lim.max))} at once.</span>
        </div>
      </div>
      <div>
        <span class="label">Quick amounts</span>
        <div class="chips mt-1">
          ${b.airtimePresets.filter((p) => p >= lim.min && p <= lim.max).map((p) => `<button type="button" class="chip" data-set="amount" data-value="${p}" aria-pressed="${String(amount) === String(p)}">${esc(naira0(p))}</button>`).join('')}
        </div>
      </div>
      <p class="small muted">Airtime is delivered to the number above. Orders are recorded as pending and marked delivered by the shop once the top-up goes through.</p>`;

    const summary = () => {
      const amt = money(S.amount);
      const ok = Number.isFinite(amt) && amt > 0;
      let warn = '';
      if (ok && amt < lim.min) warn = `<p class="small danger-text">Minimum for ${esc(net)} is ${esc(naira0(lim.min))}.</p>`;
      if (ok && amt > lim.max) warn = `<p class="small danger-text">Maximum for ${esc(net)} at once is ${esc(naira0(lim.max))}.</p>`;
      return row('Product', `${esc(net)} airtime`)
        + row('Phone', S.phone ? esc(V.normNG(S.phone) || S.phone) : '—')
        + row('Amount', ok ? esc(naira0(amt)) : '—')
        + warn
        + totalRow('Total', ok ? esc(naira0(amt)) : '—')
        + balanceHint(ok ? amt : 0)
        + pinField();
    };

    body.innerHTML = shell({
      kind: 'airtime', left, summary,
      payLabel: `Buy airtime${amountOk ? ' · ' + naira0(amount) : ''}`,
    });

    wireForm($('#buy-form'), {
      kind: 'airtime', endpoint: '/api/purchase/airtime', busyText: 'Placing order…',
      summary, label: () => `Buy airtime${amountOk ? ' · ' + naira0(money(S.amount)) : ''}`,
      validate: () => {
        if (!V.validNgPhone(S.phone)) return { error: 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.' };
        const amt = money(S.amount);
        if (!Number.isFinite(amt) || !Number.isInteger(amt)) return { error: 'Enter a whole naira amount for airtime.' };
        if (amt < lim.min || amt > lim.max) return { error: `${net} airtime runs from ${naira0(lim.min)} to ${naira0(lim.max)} at once — enter an amount in that range.` };
        return { body: { network: net, phone: S.phone.trim(), amountNaira: amt, pin: String(S.pin || '') }, title: 'Airtime order recorded' };
      },
      after: () => { S.amount = ''; },
    });
  }

  /* ------------------------------------------------------------------ */
  /* DATA                                                                */
  /* ------------------------------------------------------------------ */
  function buildData(body, S, b) {
    if (!b.catalog.networks.includes(S.dataNet)) S.dataNet = b.catalog.networks[0];
    const net = S.dataNet;
    const plans = b.catalog.plans.filter((p) => p.network === net);
    if (S.planId && !plans.some((p) => p.id === S.planId)) S.planId = '';
    const chosen = plans.find((p) => p.id === S.planId) || null;

    const left = `
      <div class="field">
        <span class="label">Network</span>
        <div class="chips" role="group" aria-label="Network">
          ${b.catalog.networks.map((n) => `<button type="button" class="chip" data-set="dataNet" data-value="${esc(n)}" data-reset="planId" aria-pressed="${n === net}">${esc(n)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <span class="label" id="plan-label">Data plan — ${esc(net)}</span>
        <div class="plan-list" role="radiogroup" aria-labelledby="plan-label">
          ${plans.map((p) => `<label class="plan-opt ${S.planId === p.id ? 'sel' : ''}">
            <span class="row" style="gap:8px"><input type="radio" name="plan" value="${esc(p.id)}" data-radio="planId" ${S.planId === p.id ? 'checked' : ''}><span><span class="sz">${esc(p.size)}</span><small>${esc(p.validity)}</small></span></span>
            <b>${esc(naira0(p.priceNaira))}</b>
          </label>`).join('')}
        </div>
      </div>
      <div class="field"><label for="data-phone">Phone number to credit</label><input id="data-phone" class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="0803 123 4567" value="${esc(S.dataPhone)}" data-bind="dataPhone"></div>
      <p class="small muted">The plan is sent to the phone number above and is valid for the period shown.</p>`;

    const summary = () => {
      const p = plans.find((x) => x.id === S.planId) || null;
      return row('Product', `${esc(net)} data`)
        + row('Plan', p ? `${esc(p.size)} · ${esc(p.validity)}` : '—')
        + row('Phone', S.dataPhone ? esc(V.normNG(S.dataPhone) || S.dataPhone) : '—')
        + totalRow('Total', p ? esc(naira0(p.priceNaira)) : '—')
        + balanceHint(p ? p.priceNaira : 0)
        + pinField();
    };

    body.innerHTML = shell({
      kind: 'data', left, summary,
      payLabel: chosen ? `Buy ${net} ${chosen.size} · ${naira0(chosen.priceNaira)}` : 'Buy data',
    });

    wireForm($('#buy-form'), {
      kind: 'data', endpoint: '/api/purchase/data', busyText: 'Placing order…',
      summary, label: () => { const p = plans.find((x) => x.id === S.planId); return p ? `Buy ${net} ${p.size} · ${naira0(p.priceNaira)}` : 'Buy data'; },
      validate: () => {
        const p = plans.find((x) => x.id === S.planId);
        if (!p) return { error: 'Choose a data plan for the selected network.' };
        if (!V.validNgPhone(S.dataPhone)) return { error: 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.' };
        return { body: { network: net, planId: p.id, phone: S.dataPhone.trim(), pin: String(S.pin || '') }, title: 'Data order recorded' };
      },
    });
  }

  /* ------------------------------------------------------------------ */
  /* ELECTRICITY                                                         */
  /* ------------------------------------------------------------------ */
  function buildElectricity(body, S, b) {
    const states = b.areas.states;
    const stateDisco = b.stateDisco || {};
    if (!states.includes(S.elecState)) S.elecState = '';
    if (!b.catalog.discos.includes(S.disco)) S.disco = (S.elecState && stateDisco[S.elecState]) || b.catalog.discos[0];
    const feePct = Number(b.settings.electricityFeePercent) || 0;
    const amount = money(S.elecAmt);
    const amountOk = Number.isFinite(amount) && amount > 0;
    const fee = amountOk ? Math.round(amount * feePct) / 100 : 0;
    const total = amountOk ? Math.round((amount + fee) * 100) / 100 : 0;
    const stateHint = S.elecState
      ? `<p class="small muted mt-1">${esc(S.elecState)} is mostly served by <b>${esc(stateDisco[S.elecState] || S.disco)}</b>. If a different company serves your area, change it in the list above.${S.elecState === 'Lagos' ? ' Some parts of Lagos (Lekki, Victoria Island, Ajah, Ijora) use Eko Electric.' : ''}</p>`
      : '';

    const left = `
      <div class="form-grid">
        <div class="field">
          <label for="elec-state">State</label>
          <select id="elec-state" class="input" data-bind="elecState" autocomplete="address-level1">
            <option value="">Choose your state</option>
            ${states.map((st) => `<option value="${esc(st)}" ${st === S.elecState ? 'selected' : ''}>${esc(st)}</option>`).join('')}
          </select>
          <span class="hint">All 36 states and the FCT.</span>
        </div>
        <div class="field">
          <label for="elec-disco">Electricity company</label>
          <select id="elec-disco" class="input" data-bind="disco">
            ${b.catalog.discos.map((d) => `<option value="${esc(d)}" ${d === S.disco ? 'selected' : ''}>${esc(d)}</option>`).join('')}
          </select>
        </div>
      </div>
      ${stateHint}
      <details class="inline-edit"><summary>Which company serves my area?</summary>
        <div class="rates-body mt-1">${V.catalogBody('electricity')}</div>
      </details>
      <div class="form-grid">
        <div class="field"><label for="elec-meter">Meter number</label><input id="elec-meter" class="input" type="text" inputmode="numeric" autocomplete="off" placeholder="10 to 15 digits" value="${esc(S.meter)}" data-bind="meter" maxlength="15"></div>
        <div class="field">
          <label for="elec-amount">Token amount (₦)</label>
          <div class="input-group"><span class="prefix">₦</span><input id="elec-amount" class="input" type="number" inputmode="numeric" min="500" max="200000" step="50" placeholder="5000" value="${esc(S.elecAmt)}" data-bind="elecAmt"></div>
          <span class="hint">From ₦500 to ₦200,000 per token.</span>
        </div>
      </div>
      <div>
        <span class="label">Quick amounts</span>
        <div class="chips mt-1">
          ${b.electricityAmounts.map((p) => `<button type="button" class="chip" data-set="elecAmt" data-value="${p}" aria-pressed="${String(amount) === String(p)}">${esc(naira0(p))}</button>`).join('')}
        </div>
      </div>
      <p class="small muted">A ${esc(feePct)}% service fee is added to every electricity token and shown in the summary before you pay. The meter token appears on the order once the shop marks it delivered.</p>`;

    const summary = () => {
      const amt = money(S.elecAmt);
      const ok = Number.isFinite(amt) && amt > 0;
      const f = ok ? Math.round(amt * feePct) / 100 : 0;
      const t = ok ? Math.round((amt + f) * 100) / 100 : 0;
      let warn = '';
      if (ok && amt < 500) warn = `<p class="small danger-text">Electricity tokens start from ₦500.</p>`;
      if (ok && amt > 200000) warn = `<p class="small danger-text">The most you can buy at once is ₦200,000.</p>`;
      return (S.elecState ? row('State', esc(S.elecState)) : '')
        + row('Company', esc(S.disco))
        + row('Meter', S.meter ? esc(digits(S.meter) || S.meter) : '—')
        + row('Token value', ok ? esc(naira0(amt)) : '—')
        + row(`Service fee (${feePct}%)`, ok ? esc(naira(ok ? f : 0)) : '—')
        + warn
        + totalRow('Total to pay', ok ? esc(naira(t)) : '—')
        + balanceHint(ok ? t : 0)
        + pinField();
    };

    body.innerHTML = shell({
      kind: 'electricity', left, summary,
      payLabel: amountOk ? `Buy electricity · ${naira(total)}` : 'Buy electricity',
    });

    wireForm($('#buy-form'), {
      kind: 'electricity', endpoint: '/api/purchase/electricity', busyText: 'Placing order…',
      summary, label: () => { const amt = money(S.elecAmt); if (!Number.isFinite(amt) || amt <= 0) return 'Buy electricity'; const f = Math.round(amt * feePct) / 100; return `Buy electricity · ${naira(Math.round((amt + f) * 100) / 100)}`; },
      validate: () => {
        const meter = digits(S.meter);
        if (!/^\d{10,15}$/.test(meter)) return { error: 'Enter a valid meter number (10 to 15 digits).' };
        const amt = money(S.elecAmt);
        if (!Number.isFinite(amt) || !Number.isInteger(amt)) return { error: 'Enter a whole naira amount for the token.' };
        if (amt < 500 || amt > 200000) return { error: 'Electricity tokens run from ₦500 to ₦200,000.' };
        return { body: { disco: S.disco, state: S.elecState || '', meterNumber: meter, amountNaira: amt, pin: String(S.pin || '') }, title: 'Electricity order recorded' };
      },
      after: () => { S.meter = ''; },
    });
  }

  /* ------------------------------------------------------------------ */
  /* CABLE TV                                                            */
  /* ------------------------------------------------------------------ */
  function buildCable(body, S, b) {
    if (!b.catalog.cableProviders.includes(S.cableProv)) S.cableProv = b.catalog.cableProviders[0];
    const prov = S.cableProv;
    const pkgs = b.catalog.cablePackages.filter((p) => p.provider === prov);
    if (S.pkgId && !pkgs.some((p) => p.id === S.pkgId)) S.pkgId = '';
    const chosen = pkgs.find((p) => p.id === S.pkgId) || null;

    const left = `
      <div class="field">
        <span class="label">Provider</span>
        <div class="chips" role="group" aria-label="Provider">
          ${b.catalog.cableProviders.map((n) => `<button type="button" class="chip" data-set="cableProv" data-value="${esc(n)}" data-reset="pkgId" aria-pressed="${n === prov}">${esc(n)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <span class="label" id="pkg-label">Package — ${esc(prov)}</span>
        <div class="plan-list" role="radiogroup" aria-labelledby="pkg-label">
          ${pkgs.map((p) => `<label class="plan-opt ${S.pkgId === p.id ? 'sel' : ''}">
            <span class="row" style="gap:8px"><input type="radio" name="pkg" value="${esc(p.id)}" data-radio="pkgId" ${S.pkgId === p.id ? 'checked' : ''}><span><span class="sz">${esc(p.name)}</span><small>${esc(p.period)}</small></span></span>
            <b>${esc(naira0(p.priceNaira))}</b>
          </label>`).join('')}
        </div>
      </div>
      <div class="field"><label for="cable-smartcard">Smartcard / IUC number</label><input id="cable-smartcard" class="input" type="text" inputmode="numeric" autocomplete="off" placeholder="8 to 15 digits" value="${esc(S.smartcard)}" data-bind="smartcard" maxlength="15"></div>
      <p class="small muted">Renewals are recorded as pending and marked delivered by the shop once the provider confirms the package on the smartcard.</p>`;

    const summary = () => {
      const p = pkgs.find((x) => x.id === S.pkgId) || null;
      return row('Provider', esc(prov))
        + row('Package', p ? `${esc(p.name)} · ${esc(p.period)}` : '—')
        + row('Smartcard / IUC', S.smartcard ? esc(digits(S.smartcard) || S.smartcard) : '—')
        + totalRow('Total', p ? esc(naira0(p.priceNaira)) : '—')
        + balanceHint(p ? p.priceNaira : 0)
        + pinField();
    };

    body.innerHTML = shell({
      kind: 'cable', left, summary,
      payLabel: chosen ? `Renew ${prov} ${chosen.name} · ${naira0(chosen.priceNaira)}` : 'Renew subscription',
    });

    wireForm($('#buy-form'), {
      kind: 'cable', endpoint: '/api/purchase/cable', busyText: 'Placing order…',
      summary, label: () => { const p = pkgs.find((x) => x.id === S.pkgId); return p ? `Renew ${prov} ${p.name} · ${naira0(p.priceNaira)}` : 'Renew subscription'; },
      validate: () => {
        const p = pkgs.find((x) => x.id === S.pkgId);
        if (!p) return { error: `Choose a ${prov} package.` };
        const sc = digits(S.smartcard);
        if (!/^\d{8,15}$/.test(sc)) return { error: 'Enter a valid smartcard / IUC number (8 to 15 digits).' };
        return { body: { provider: prov, packageId: p.id, smartcardNumber: sc, pin: String(S.pin || '') }, title: 'Cable order recorded' };
      },
    });
  }

  /* ------------------------------------------------------------------ */
  /* GIFT CARDS                                                          */
  /* ------------------------------------------------------------------ */
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        try {
          let maxDim = 1400;
          let quality = 0.82;
          let out = '';
          for (let attempt = 0; attempt < 4; attempt++) {
            const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
            const w = Math.max(1, Math.round(img.naturalWidth * scale));
            const h = Math.max(1, Math.round(img.naturalHeight * scale));
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            out = c.toDataURL('image/jpeg', quality);
            if (out.length <= 1900000) break;
            if (quality > 0.5) quality -= 0.12; else maxDim = Math.round(maxDim * 0.75);
          }
          resolve(out);
        } catch (err) { reject(err); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image file.')); };
      img.src = url;
    });
  }

  function buildGift(body, S, b) {
    const countries = Object.keys(b.giftCountries);
    if (!b.catalog.giftCardBrands.includes(S.gBrand)) S.gBrand = b.catalog.giftCardBrands[0];
    if (S.gRegion !== 'Other' && !b.giftCountries[S.gRegion]) S.gRegion = 'US';
    const isOtherBrand = S.gBrand === 'Other';
    const isOtherRegion = S.gRegion === 'Other';
    const currency = isOtherRegion ? '' : (b.giftCountries[S.gRegion] || '');
    if (!isOtherRegion) S.gCurrency = currency;

    const payoutNow = () => {
      const face = Number(S.gFace); const rate = Number(S.gRate); const qty = Number(S.gQty);
      if (!Number.isFinite(face) || !Number.isFinite(rate) || !Number.isFinite(qty) || face <= 0 || rate <= 0 || qty <= 0) return NaN;
      return Math.round(face * rate * qty * 100) / 100;
    };

    const left = `
      <div class="form-grid">
        <div class="field">
          <label for="gift-brand">Gift card brand</label>
          <select id="gift-brand" class="input" data-bind="gBrand">
            ${b.catalog.giftCardBrands.map((x) => `<option value="${esc(x)}" ${x === S.gBrand ? 'selected' : ''}>${esc(x)}</option>`).join('')}
          </select>
          ${isOtherBrand ? `<input class="input mt-1" id="gift-custom-brand" type="text" maxlength="40" placeholder="Type the gift card brand" value="${esc(S.gCustomBrand)}" data-bind="gCustomBrand" aria-label="Gift card brand name">` : ''}
        </div>
        <div class="field">
          <label for="gift-region">Card country</label>
          <select id="gift-region" class="input" data-bind="gRegion">
            ${countries.map((x) => `<option value="${esc(x)}" ${x === S.gRegion ? 'selected' : ''}>${esc(x)} (${esc(b.giftCountries[x])})</option>`).join('')}
            <option value="Other" ${isOtherRegion ? 'selected' : ''}>Other country…</option>
          </select>
          ${isOtherRegion ? `<div class="form-grid mt-1">
            <input class="input" id="gift-custom-region" type="text" maxlength="40" placeholder="Country name" value="${esc(S.gCustomRegion)}" data-bind="gCustomRegion" aria-label="Card country name">
            <input class="input" id="gift-custom-currency" type="text" maxlength="8" placeholder="Currency, e.g. USD" value="${esc(S.gCustomCurrency)}" data-bind="gCustomCurrency" aria-label="Card currency code">
          </div>` : ''}
        </div>
        <div class="field">
          <label for="gift-face">Face value (card currency)</label>
          <input id="gift-face" class="input" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="100" value="${esc(S.gFace)}" data-bind="gFace">
          <span class="hint">${isOtherRegion ? 'Amount printed on the card.' : `Amount in ${esc(currency)} printed on the card.`}</span>
        </div>
        <div class="field">
          <label for="gift-rate">Rate (₦ per 1 ${isOtherRegion ? 'unit' : esc(currency)})</label>
          <div class="input-group"><span class="prefix">₦</span><input id="gift-rate" class="input" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="1500" value="${esc(S.gRate)}" data-bind="gRate"></div>
          <span class="hint">The naira you receive for each 1 ${isOtherRegion ? 'unit' : esc(currency)} of card value — agree it with the shop first.</span>
        </div>
        <div class="field">
          <label for="gift-qty">Quantity</label>
          <input id="gift-qty" class="input" type="number" inputmode="numeric" min="1" max="100" step="1" value="${esc(S.gQty)}" data-bind="gQty">
        </div>
        <div class="field">
          <label for="gift-format">Card format</label>
          <select id="gift-format" class="input" data-bind="gFormat">
            <option value="E-code" ${S.gFormat === 'E-code' ? 'selected' : ''}>E-code</option>
            <option value="Physical card" ${S.gFormat === 'Physical card' ? 'selected' : ''}>Physical card</option>
          </select>
        </div>
        <div class="field span2">
          <label for="gift-code">Card / claim code</label>
          <textarea id="gift-code" class="input" maxlength="200" placeholder="Paste the code here (kept private — only the shop owner can see it)" data-bind="gCode">${esc(S.gCode)}</textarea>
        </div>
        <div class="field span2">
          <label for="gift-photo">Photo of the card (instead of the code)</label>
          <input id="gift-photo" class="input" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Photo of the gift card">
          <span class="hint">PNG, JPEG or WebP. Large photos are compressed automatically.</span>
          ${S.photo ? `<div class="photo-preview">
            <img src="${esc(S.photo)}" alt="Gift card photo preview">
            <div class="grow small"><b>${esc(S.photoName || 'Card photo')}</b><br><span class="muted">Ready to upload with the sale</span></div>
            <button type="button" class="btn btn-sm btn-danger" data-shop-act="remove-photo">Remove</button>
          </div>` : ''}
        </div>
      </div>
      <p class="small muted">A gift-card sale is not a purchase — it adds money to your wallet. The payout is credited after the shop owner checks the card and marks it paid. Only sell cards you own; cancelled or already-used cards are rejected.</p>`;

    const summary = () => {
      const payout = payoutNow();
      const brand = isOtherBrand ? (S.gCustomBrand.trim() || '—') : S.gBrand;
      const region = isOtherRegion ? (S.gCustomRegion.trim() || '—') : S.gRegion;
      const cur = isOtherRegion ? (String(S.gCustomCurrency || '').trim().toUpperCase() || '—') : currency;
      const face = Number(S.gFace);
      const rate = Number(S.gRate);
      const qty = Number(S.gQty);
      return row('Brand', esc(brand))
        + row('Country', esc(region))
        + row('Currency', esc(cur))
        + row('Face value', Number.isFinite(face) && face > 0 ? `${esc(String(face))} ${esc(cur)}` : '—')
        + row('Rate', Number.isFinite(rate) && rate > 0 ? `${esc(naira0(rate))} per 1 ${esc(cur)}` : '—')
        + row('Quantity', Number.isFinite(qty) && qty > 0 ? esc(String(qty)) : '—')
        + row('Format', esc(S.gFormat))
        + totalRow('Payout to wallet', Number.isFinite(payout) && payout > 0 ? esc(naira(payout)) : '—')
        + `<p class="small muted" style="margin-top:8px">Nothing is paid now. The naira payout lands in your wallet once the card is checked and marked paid.</p>`;
    };

    body.innerHTML = shell({
      kind: 'giftcard', left, summary,
      payLabel: 'Record gift card sale',
    });

    const fileInput = $('#gift-photo');
    if (fileInput) {
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          V.toast('Use a PNG, JPEG or WebP image.', 'err');
          fileInput.value = '';
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          V.toast('That photo is larger than 10 MB. Use a smaller one.', 'err');
          fileInput.value = '';
          return;
        }
        try {
          const dataUrl = await compressImage(file);
          if (dataUrl.length > 1960000) { V.toast('The photo is still too large after compressing. Try a smaller photo.', 'err'); return; }
          S.photo = dataUrl;
          S.photoName = file.name;
          V.render();
        } catch (err) {
          V.toast(err.message || 'Could not read that image.', 'err');
        }
      });
    }
    $$('[data-shop-act="remove-photo"]', body).forEach((btn) => btn.addEventListener('click', () => { S.photo = ''; S.photoName = ''; V.render(); }));

    wireForm($('#buy-form'), {
      kind: 'giftcard', endpoint: '/api/giftcards', busyText: 'Recording sale…',
      summary, label: () => 'Record gift card sale',
      validate: () => {
        const brand = isOtherBrand ? S.gCustomBrand.trim() : S.gBrand;
        if (brand.length < 2 || brand.length > 40) return { error: 'Choose the gift card brand (or type it in if you picked “Other”).' };
        let region = S.gRegion;
        let currencyCode = currency;
        let customCurrency = '';
        if (isOtherRegion) {
          region = S.gCustomRegion.trim();
          if (region.length < 2) return { error: 'Type in the card’s country.' };
          const typed = String(S.gCustomCurrency || '').trim().toUpperCase().slice(0, 8);
          if (typed.length < 3) return { error: 'Type the card’s currency code, e.g. USD.' };
          if (b.currencies.includes(typed)) currencyCode = typed;
          else { currencyCode = 'Other'; customCurrency = typed; }
        }
        const face = Number(S.gFace);
        if (!Number.isFinite(face) || face <= 0 || face > 100000) return { error: 'Enter the card’s face value as a number above 0.' };
        const rate = Number(S.gRate);
        if (!Number.isFinite(rate) || rate <= 0 || rate > 1000000) return { error: 'Enter the agreed rate (₦ per unit) as a number above 0.' };
        const qty = Number(S.gQty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 100) return { error: 'Quantity must be a whole number from 1 to 100.' };
        const code = S.gCode.trim();
        if (!code && !S.photo) return { error: 'Enter the card code or upload a photo of the card.' };
        if (code.length > 200) return { error: 'The card code is too long (200 characters max).' };
        return {
          body: {
            brand: S.gBrand, customBrand: S.gCustomBrand.trim(), region: S.gRegion, customRegion: S.gCustomRegion.trim(),
            currency: currencyCode, customCurrency, faceValue: face, rateNaira: rate, quantity: qty,
            format: S.gFormat, cardCode: code, image: S.photo || '',
          },
          title: 'Gift card sale recorded — pending check',
        };
      },
      after: () => { S.gCode = ''; S.photo = ''; S.photoName = ''; S.gFace = ''; },
    });
  }
})(window.V);
