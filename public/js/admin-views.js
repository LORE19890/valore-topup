/* Valore Top Up — Admin console tab views */
(function () {
  'use strict';
  const { $, esc, icon, fmtKobo, fmtDate, fmtShort, toast, confirmDialog, api, setBusy, showError, money, csvDownload } = V;
  const A = window.A;
  const TX_TYPES = ['airtime', 'data', 'electricity', 'cable', 'giftcard', 'funding', 'promo', 'adjustment'];
  const PURCHASE = ['airtime', 'data', 'electricity', 'cable'];

  /* ================================================================== */
  /* OVERVIEW                                                            */
  /* ================================================================== */
  A.views.overview = function (root, data) {
    const s = data.stats;
    const stats = [
      ['Customers', s.customers, `${s.activeCustomers} active · ${s.pendingCustomers} pending`, 'customers'],
      ['Wallet float', fmtKobo(s.walletFloatKobo), 'held across customer wallets'],
      ['Top-ups to confirm', s.pendingFunding, 'bank transfers waiting', 'funding'],
      ['Orders pending', s.pendingOrders, 'airtime, data, bills & TV', 'transactions'],
      ['Gift cards to check', s.pendingGift, 'waiting for payout decision', 'transactions'],
      ['Unread messages', s.unreadMessages, 'customer questions', 'messages'],
      ['Sales volume', fmtKobo(s.salesVolumeKobo), 'all orders except failed'],
      ['Electricity fees earned', fmtKobo(s.feesEarnedKobo), 'service fees collected'],
      ['Gift cards paid', fmtKobo(s.giftPaidKobo), 'paid out to customer wallets'],
      ['Active promos', s.promosActive, 'promo codes running', 'promos'],
    ];
    root.innerHTML = `<div class="row between wrap">
        <div><h1>Overview</h1><p class="muted">Shop at a glance. Numbers refresh each time you open this tab.</p></div>
        <button class="btn btn-sm btn-soft" type="button" id="ov-refresh">${icon('refresh')} Refresh</button>
      </div>
      <div class="admin-stats mt-3">
        ${stats.map(([k, v, sub, tab]) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v">${esc(String(v))}</div><div class="s">${esc(sub)}${tab ? ` · <button class="btn-link small" type="button" data-atab="${tab}">Open</button>` : ''}</div></div>`).join('')}
      </div>
      <div class="section-head"><div><h2>Recent activity</h2><p>The last 8 transactions across the shop.</p></div></div>
      ${data.recent.length ? `<div class="table-wrap"><table class="data">
        <thead><tr><th>When</th><th>Customer</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>${data.recent.map((t) => `<tr>
          <td class="nowrap">${esc(fmtShort(t.createdAt))}</td>
          <td>${esc(t.customer ? t.customer.name + ' (No. ' + t.customer.customerNumber + ')' : '—')}</td>
          <td>${esc(t.description || t.type)}</td>
          <td class="nowrap">${esc(fmtKobo(t.amountKobo))}</td>
          <td><span class="badge ${esc(t.status)}">${esc(V.statusText(t.status))}</span></td>
        </tr>`).join('')}</tbody>
      </table></div>` : `<div class="empty"><div class="big-ico">${icon('receipt')}</div><b>No activity yet</b><p class="small">Funding requests, orders and gift-card sales will appear here.</p></div>`}`;
    const btn = $('#ov-refresh');
    if (btn) btn.addEventListener('click', () => { A.reload(); toast('Refreshed.'); });
  };

  /* ================================================================== */
  /* FUNDING REQUESTS                                                    */
  /* ================================================================== */
  A.views.funding = function (root, data) {
    const list = data.funding || [];
    root.innerHTML = `<h1>Funding requests</h1>
      <p class="muted">Approve a bank transfer only after you have seen the money in the shop bank account. Approving credits the customer’s wallet immediately.</p>
      <div class="mt-3" id="funding-list">
        ${list.length ? list.map((f) => {
          const c = f.customer;
          return `<article class="item-card">
            <div class="row between wrap">
              <div>
                <b>${esc(c ? c.name : 'Unknown customer')}</b>
                <span class="muted small">${c ? `· ${esc(c.email)} · Cust. No. ${c.customerNumber}` : ''}</span>
                <div class="small muted">${esc(f.method || 'Bank transfer')} · Ref <span class="mono">${esc(f.ref)}</span> · requested ${esc(fmtDate(f.createdAt))}</div>
              </div>
              <div class="right">
                <div style="font-family:var(--font-display);font-size:1.3rem;font-weight:700" class="gold-text">${esc(fmtKobo(f.amountKobo))}</div>
                <span class="badge ${esc(f.status)}">${esc(V.statusText(f.status))}</span>
              </div>
            </div>
            ${f.status === 'pending'
              ? `<div class="row wrap mt-2">
                  <button class="btn btn-ok btn-sm" type="button" data-fund="${f.id}" data-decision="approve">${icon('check')} Approve &amp; credit wallet</button>
                  <button class="btn btn-danger btn-sm" type="button" data-fund="${f.id}" data-decision="reject">Reject</button>
                </div>`
              : `<div class="small muted mt-2">Decided ${f.decidedAt ? esc(fmtDate(f.decidedAt)) : ''}</div>`}
          </article>`;
        }).join('') : `<div class="empty"><div class="big-ico">${icon('bank')}</div><b>No transfer requests yet</b><p class="small">When a customer asks for bank transfer details in their Wallet, their request appears here for you to confirm.</p></div>`}
      </div>`;

    const listEl = $('#funding-list');
    if (!listEl) return;
    listEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-fund]');
      if (!btn) return;
      const f = list.find((x) => String(x.id) === btn.dataset.fund);
      if (!f) return;
      const decision = btn.dataset.decision;
      const name = f.customer ? f.customer.name : 'this customer';
      const ok = decision === 'approve'
        ? await confirmDialog({
            title: 'Approve this transfer?',
            message: `${fmtKobo(f.amountKobo)} will be added to ${name}'s wallet right away. Only approve after you have seen the money in your bank account.`,
            confirmText: 'Approve & credit',
          })
        : await confirmDialog({
            title: 'Reject this request?',
            message: `No money will be added to ${name}'s wallet. The request is marked rejected — ask the customer to send a new request if they still want to fund their wallet.`,
            confirmText: 'Reject request',
            danger: true,
          });
      if (!ok) return;
      setBusy(btn, true, 'Saving…');
      try {
        const res = await api('POST', `/api/admin/funding/${f.id}/decision`, { decision });
        toast(res.message || 'Decision saved.', 'ok');
        A.reload();
      } catch (err) {
        toast(err.message, 'err');
        setBusy(btn, false);
      }
    });
  };

  /* ================================================================== */
  /* TRANSACTIONS                                                        */
  /* ================================================================== */
  function txItem(t) {
    const d = t.details || {};
    const rows = [['Reference', 'TX-' + String(t.id).padStart(6, '0')], ['Recorded', fmtDate(t.createdAt)]];
    if (t.updatedAt && t.updatedAt !== t.createdAt) rows.push(['Updated', fmtDate(t.updatedAt)]);
    for (const k of Object.keys(d)) {
      if (k === 'planId' || k === 'packageId') continue; // internal ids
      let v = d[k];
      if (v == null || v === '' || k === 'photoUrl') continue;
      if (k === 'valueKobo' || k === 'feeKobo') v = fmtKobo(v);
      else if (k === 'amountNaira' || k === 'rateNaira') v = V.naira0(v);
      else if (k === 'faceValue' && d.currency) v = `${v} ${d.currency}`;
      rows.push([V.DETAIL_LABELS[k] || k, String(v)]);
    }
    const flags = `<span class="badge ${esc(t.status)}">${esc(V.statusText(t.status))}</span>${t.refunded ? ' <span class="badge info">Refunded</span>' : ''}`;
    let actions = '';
    if (t.status === 'pending' && PURCHASE.includes(t.type)) {
      actions = `<div class="row wrap mt-2">
        ${t.type === 'electricity' ? `<input class="input" style="max-width:280px" id="tok-${t.id}" type="text" inputmode="numeric" placeholder="Meter token (leave empty to auto-generate)" aria-label="Meter token">` : ''}
        <button class="btn btn-ok btn-sm" type="button" data-tx="${t.id}" data-tx-act="delivered">${icon('check')} Mark delivered</button>
        <button class="btn btn-danger btn-sm" type="button" data-tx="${t.id}" data-tx-act="failed">Mark failed &amp; refund</button>
      </div>`;
    } else if (t.status === 'pending' && t.type === 'giftcard') {
      actions = `<div class="row wrap mt-2">
        <button class="btn btn-ok btn-sm" type="button" data-tx="${t.id}" data-tx-act="paid">${icon('check')} Mark paid — credit wallet</button>
        <button class="btn btn-danger btn-sm" type="button" data-tx="${t.id}" data-tx-act="reject">Reject card</button>
      </div>`;
    }
    const photo = d.photoUrl ? `<div class="mt-2"><span class="dk">Card photo</span><img class="card-photo" src="${esc(d.photoUrl)}" alt="Gift card photo uploaded by the customer"></div>` : '';
    return `<article class="item-card">
      <div class="row between wrap top">
        <div class="grow">
          <div class="strong">${esc(t.description || V.TYPE_LABEL[t.type] || t.type)}</div>
          <div class="small muted">${t.customer ? `${esc(t.customer.name)} · ${esc(t.customer.email)}${t.customer.phone ? ' · ' + esc(t.customer.phone) : ''}${t.customer.customerNumber ? ' · No. ' + t.customer.customerNumber : ''}` : 'Unknown customer'} · ${esc(V.TYPE_LABEL[t.type] || t.type)}</div>
        </div>
        <div class="right"><div style="font-weight:700">${esc(fmtKobo(t.amountKobo))}</div><div class="badge-row" style="justify-content:flex-end">${flags}</div></div>
      </div>
      <div class="tx-details mt-2" style="border:1px solid var(--border);border-radius:12px">${rows.map((r) => `<div><span class="dk">${esc(r[0])}</span>${esc(r[1])}</div>`).join('')}</div>
      ${photo}${actions}
    </article>`;
  }

  A.views.transactions = function (root, data) {
    const txs = data.transactions || [];
    const F = A.txFilters;
    root.innerHTML = `<div class="row between wrap">
        <div><h1>Transactions</h1><p class="muted">Confirm deliveries, refund failed orders, and pay or reject gift-card sales.</p></div>
        <button class="btn btn-sm btn-soft" type="button" id="tx-export">${icon('download')} Export CSV</button>
      </div>
      <div class="card flat mt-3">
        <div class="form-grid" style="grid-template-columns:1.4fr 1fr 1fr">
          <div class="field"><label for="tx-q">Search</label><input id="tx-q" class="input" type="search" placeholder="Customer, description, reference…" value="${esc(F.q)}"></div>
          <div class="field"><label for="tx-status">Status</label><select id="tx-status" class="input">${['', 'pending', 'delivered', 'completed', 'failed'].map((s) => `<option value="${s}" ${F.status === s ? 'selected' : ''}>${s ? V.statusText(s) : 'All statuses'}</option>`).join('')}</select></div>
          <div class="field"><label for="tx-type">Type</label><select id="tx-type" class="input"><option value="">All types</option>${TX_TYPES.map((t) => `<option value="${t}" ${F.type === t ? 'selected' : ''}>${esc(V.TYPE_LABEL[t])}</option>`).join('')}</select></div>
        </div>
      </div>
      <div class="mt-3" id="tx-list"></div>`;

    const listEl = $('#tx-list');
    const filtered = () => txs.filter((t) => {
      if (F.status && t.status !== F.status) return false;
      if (F.type && t.type !== F.type) return false;
      if (!F.q) return true;
      const hay = [
        'tx-' + t.id, t.id, t.type, V.TYPE_LABEL[t.type] || '', t.description || '', t.status,
        t.customer ? `${t.customer.name} ${t.customer.email} ${t.customer.phone || ''}` : '',
        ...Object.values(t.details || {}),
      ].join(' ').toLowerCase();
      return hay.includes(F.q.toLowerCase());
    });
    const paint = () => {
      const items = filtered();
      if (!items.length) {
        listEl.innerHTML = `<div class="empty"><div class="big-ico">${icon('receipt')}</div><b>No transactions found</b><p class="small">${txs.length ? 'Try changing the search or filters.' : 'Orders, funding and gift-card sales will show here as they happen.'}</p></div>`;
        return;
      }
      listEl.innerHTML = items.map(txItem).join('');
    };
    paint();

    $('#tx-q').addEventListener('input', (e) => { F.q = e.target.value; paint(); });
    $('#tx-status').addEventListener('change', (e) => { F.status = e.target.value; paint(); });
    $('#tx-type').addEventListener('change', (e) => { F.type = e.target.value; paint(); });
    $('#tx-export').addEventListener('click', () => {
      const items = filtered();
      if (!items.length) { toast('Nothing to export with these filters.', 'err'); return; }
      csvDownload(`valore-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Reference', 'Date (UTC)', 'Customer', 'Email', 'Type', 'Description', 'Amount (NGN)', 'Status', 'Token', 'Card code'],
        items.map((t) => [
          'TX-' + String(t.id).padStart(6, '0'), new Date(t.createdAt).toISOString(), t.customer ? t.customer.name : '',
          t.customer ? t.customer.email : '', V.TYPE_LABEL[t.type] || t.type, t.description || '',
          (Number(t.amountKobo) / 100).toFixed(2), t.status, t.token || '', (t.details && t.details.cardCode) || '',
        ]));
      toast(`Exported ${items.length} transaction${items.length === 1 ? '' : 's'} as CSV.`, 'ok');
    });

    listEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-tx]');
      if (!btn) return;
      const tx = txs.find((x) => String(x.id) === btn.dataset.tx);
      if (!tx) return;
      const act = btn.dataset.txAct;
      const name = tx.customer ? tx.customer.name : 'the customer';
      let body = null;
      if (act === 'delivered') {
        const tokenEl = document.getElementById('tok-' + tx.id);
        const token = tokenEl ? tokenEl.value.replace(/\D/g, '') : '';
        const ok = await confirmDialog({
          title: 'Mark as delivered?',
          message: tx.type === 'electricity'
            ? `Confirm the ${fmtKobo(tx.amountKobo)} electricity order for ${name} was paid. The token ${token ? 'you entered' : 'will be auto-generated and shown to the customer'}. Only do this after the bill is actually paid.`
            : `Confirm the ${fmtKobo(tx.amountKobo)} ${V.TYPE_LABEL[tx.type]} order for ${name} was actually sent. Only mark it delivered after the top-up or renewal has gone through.`,
          confirmText: 'Mark delivered',
        });
        if (ok) body = { status: 'delivered', token: token || undefined };
      } else if (act === 'failed') {
        const ok = await confirmDialog({
          title: 'Mark as failed and refund?',
          message: `${fmtKobo(tx.amountKobo)} will be returned to ${name}'s wallet. This cannot be undone.`,
          confirmText: 'Refund wallet',
          danger: true,
        });
        if (ok) body = { status: 'failed' };
      } else if (act === 'paid') {
        const ok = await confirmDialog({
          title: 'Pay this gift card?',
          message: `${fmtKobo(tx.amountKobo)} will be credited to ${name}'s wallet right away. Only pay after you have checked the card is valid and unused.`,
          confirmText: 'Mark paid & credit wallet',
        });
        if (ok) body = { status: 'completed' };
      } else if (act === 'reject') {
        const ok = await confirmDialog({
          title: 'Reject this gift card?',
          message: `Nothing will be paid to ${name}. The sale is marked failed.`,
          confirmText: 'Reject card',
          danger: true,
        });
        if (ok) body = { status: 'failed' };
      }
      if (!body) return;
      setBusy(btn, true, 'Saving…');
      try {
        await api('POST', `/api/admin/transactions/${tx.id}/status`, body);
        toast('Transaction updated.', 'ok');
        A.reload();
      } catch (err) {
        toast(err.message, 'err');
        setBusy(btn, false);
      }
    });
  };

  /* ================================================================== */
  /* CUSTOMERS                                                           */
  /* ================================================================== */
  A.views.customers = function (root, data) {
    const list = data.customers || [];
    root.innerHTML = `<h1>Customers</h1>
      <p class="muted">Activate, suspend, unlock or adjust wallet balances. Customers register from the shop page.</p>
      <div class="card flat mt-3"><div class="field"><label for="cust-search">Search customers</label><input id="cust-search" class="input" type="search" placeholder="Name, email, phone, customer number…"></div></div>
      <div class="mt-3" id="cust-list"></div>`;
    const listEl = $('#cust-list');

    const paint = (q) => {
      const query = String(q || '').trim().toLowerCase();
      const items = list.filter((c) => !query || [c.name, c.email, c.phone, String(c.customerNumber), c.state, c.lga, c.status].join(' ').toLowerCase().includes(query));
      if (!items.length) {
        listEl.innerHTML = `<div class="empty"><div class="big-ico">${icon('user')}</div><b>${list.length ? 'No customers match your search' : 'No customers yet'}</b><p class="small">${list.length ? 'Try a different word.' : 'When someone signs up on the shop page they will appear here.'}</p></div>`;
        return;
      }
      listEl.innerHTML = items.map((c) => `<article class="item-card">
        <div class="row between wrap top">
          <div class="grow">
            <b>${esc(c.name)}</b> <span class="muted small">· Cust. No. ${c.customerNumber}</span>
            <div class="badge-row mt-1">
              <span class="badge ${esc(c.status)}">${esc(c.status === 'active' ? 'Active' : V.statusText(c.status))}</span>
              ${c.locked ? '<span class="badge pending">Login locked</span>' : ''}
              ${c.pinLocked ? '<span class="badge pending">PIN locked</span>' : ''}
              ${c.hasPin ? '<span class="badge info">PIN set</span>' : ''}
            </div>
            <div class="small muted mt-1">${esc(c.email)} · ${esc(c.phone)}<br>${esc(c.lga)}, ${esc(c.state)} · joined ${esc(fmtDate(c.createdAt))}</div>
          </div>
          <div class="right">
            <div class="tiny muted" style="text-transform:uppercase;letter-spacing:.1em;font-weight:700">Wallet</div>
            <div style="font-family:var(--font-display);font-size:1.3rem;font-weight:700" class="gold-text">${esc(fmtKobo(c.balanceKobo))}</div>
          </div>
        </div>
        <div class="row wrap mt-2">
          ${c.status === 'pending' ? `<button class="btn btn-ok btn-sm" type="button" data-cust="${c.id}" data-cust-act="activate">${icon('check')} Approve account</button>` : ''}
          ${c.status === 'suspended' ? `<button class="btn btn-ok btn-sm" type="button" data-cust="${c.id}" data-cust-act="activate">Activate</button>` : `<button class="btn btn-danger btn-sm" type="button" data-cust="${c.id}" data-cust-act="suspend">Suspend</button>`}
          ${c.locked ? `<button class="btn btn-soft btn-sm" type="button" data-cust="${c.id}" data-cust-act="unlock">Unlock login</button>` : ''}
          ${c.hasPin ? `<button class="btn btn-soft btn-sm" type="button" data-cust="${c.id}" data-cust-act="reset-pin">Reset transaction PIN</button>` : ''}
        </div>
        <details class="inline-edit">
          <summary>Credit or debit wallet</summary>
          <div class="form-grid mt-2">
            <div class="field"><label for="adj-amt-${c.id}">Amount (₦)</label><div class="input-group"><span class="prefix">₦</span><input class="input adj-amount" id="adj-amt-${c.id}" type="number" inputmode="numeric" min="1" step="1" placeholder="1000"></div></div>
            <div class="field"><label for="adj-note-${c.id}">Note (optional)</label><input class="input adj-note" id="adj-note-${c.id}" type="text" maxlength="120" placeholder="e.g. bank transfer confirmed"></div>
          </div>
          <div class="row wrap mt-2">
            <button class="btn btn-ok btn-sm" type="button" data-cust="${c.id}" data-cust-act="credit">${icon('plus')} Credit wallet</button>
            ${c.balanceKobo > 0 ? `<button class="btn btn-danger btn-sm" type="button" data-cust="${c.id}" data-cust-act="debit">Debit wallet</button>` : ''}
          </div>
        </details>
      </article>`).join('');
    };
    paint('');
    $('#cust-search').addEventListener('input', (e) => paint(e.target.value));

    listEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-cust]');
      if (!btn) return;
      const c = list.find((x) => String(x.id) === btn.dataset.cust);
      if (!c) return;
      const act = btn.dataset.custAct;
      let body = null;
      if (act === 'suspend') {
        const ok = await confirmDialog({ title: 'Suspend this customer?', message: `${c.name} will not be able to sign in or buy anything until reactivated.`, confirmText: 'Suspend', danger: true });
        if (!ok) return;
        body = { action: 'suspend' };
      } else if (act === 'activate') {
        body = { action: 'activate' };
      } else if (act === 'unlock') {
        body = { action: 'unlock' };
      } else if (act === 'reset-pin') {
        const ok = await confirmDialog({ title: 'Reset transaction PIN?', message: `${c.name}'s 4-digit PIN will be removed. They can set a new PIN in Wallet.`, confirmText: 'Reset PIN', danger: true });
        if (!ok) return;
        body = { action: 'reset-pin' };
      } else if (act === 'credit' || act === 'debit') {
        const det = btn.closest('details');
        const amount = money(det.querySelector('.adj-amount').value);
        const note = det.querySelector('.adj-note').value.trim();
        if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) { toast('Enter a whole naira amount above 0.', 'err'); return; }
        const verb = act === 'credit' ? 'Credit' : 'Debit';
        const ok = await confirmDialog({
          title: `${verb} this wallet?`,
          message: `${fmtKobo(amount * 100)} will be ${act === 'credit' ? 'added to' : 'removed from'} ${c.name}'s wallet${note ? ' — ' + note : ''}.`,
          confirmText: `${verb} wallet`,
          danger: act === 'debit',
        });
        if (!ok) return;
        body = { action: act, amountNaira: amount, note };
      }
      if (!body) return;
      setBusy(btn, true, 'Saving…');
      try {
        await api('POST', `/api/admin/customers/${c.id}/action`, body);
        toast(`${c.name} updated.`, 'ok');
        A.reload();
      } catch (err) {
        toast(err.message, 'err');
        setBusy(btn, false);
      }
    });
  };

  /* ================================================================== */
  /* MESSAGES                                                            */
  /* ================================================================== */
  A.views.messages = function (root, data) {
    const threads = data.threads || [];
    if (!threads.length) {
      root.innerHTML = `<h1>Messages</h1><p class="muted">Customer questions arrive here. Reply in the thread and the customer sees it in the shop’s Support tab.</p>
        <div class="empty mt-3"><div class="big-ico">${icon('support')}</div><b>No conversations yet</b><p class="small">When a customer sends a message from the Support tab it appears here.</p></div>`;
      return;
    }
    if (A.selThread == null || !threads.some((t) => t.customer.id === A.selThread)) A.selThread = threads[0].customer.id;
    const sel = threads.find((t) => t.customer.id === A.selThread) || threads[0];

    root.innerHTML = `<h1>Messages</h1>
      <p class="muted">Customer questions arrive here. Reply in the thread and the customer sees it in the shop’s Support tab.</p>
      <div class="thread-grid mt-3">
        <div class="card flat">
          <div class="thread-list" id="thread-list">
            ${threads.map((t) => `<button type="button" class="thread-btn ${t.customer.id === sel.customer.id ? 'sel' : ''}" data-thread="${t.customer.id}">
              ${t.unread ? `<span class="dot" aria-label="Unread messages"></span>` : ''}
              <span class="grow"><span class="nm">${esc(t.customer.name)}</span><br><span class="pv">${esc((t.messages[t.messages.length - 1] || {}).body || '')}</span></span>
              <span class="tiny muted nowrap">${esc(fmtShort(t.lastAt))}</span>
            </button>`).join('')}
          </div>
        </div>
        <div class="card" id="thread-panel">
          <div class="row between wrap">
            <div><b>${esc(sel.customer.name)}</b> <span class="muted small">· Cust. No. ${sel.customer.customerNumber} · ${esc(sel.customer.email)}</span></div>
            <span class="badge ${esc(sel.customer.status)}">${esc(V.statusText(sel.customer.status))}</span>
          </div>
          <div class="msg-list thread-msg-list mt-3" id="admin-msg-list">
            ${sel.messages.map((m) => {
              const owner = m.sender === 'owner';
              return `<div class="msg ${owner ? 'customer' : 'owner'}"><span class="meta">${owner ? 'You (shop)' : esc(sel.customer.name)} · ${esc(fmtShort(m.createdAt))}</span>${esc(m.body)}</div>`;
            }).join('')}
          </div>
          <form id="reply-form" class="stack mt-2" novalidate>
            <div class="field"><label for="reply-body">Reply as the shop</label><textarea id="reply-body" class="input" maxlength="2000" placeholder="Type your reply…"></textarea></div>
            <div id="reply-error"></div>
            <button class="btn" type="submit">${icon('send')} Send reply</button>
          </form>
        </div>
      </div>`;

    const ml = $('#admin-msg-list');
    if (ml) ml.scrollTop = ml.scrollHeight;

    $('#thread-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-thread]');
      if (!b) return;
      const cid = Number(b.dataset.thread);
      A.selThread = cid;
      try { await api('POST', `/api/admin/messages/${cid}/read`, {}); } catch (err) { /* ignore */ }
      try { await A.load('messages', true); } catch (err) { /* ignore */ }
      if (A.tab === 'messages') A.render();
    });

    // Opening a thread with unread messages marks it as read.
    if (sel.unread) {
      api('POST', `/api/admin/messages/${sel.customer.id}/read`, {})
        .then(() => A.load('messages', true))
        .then(() => { if (A.tab === 'messages' && A.selThread === sel.customer.id) A.render(); })
        .catch(() => {});
    }

    const form = $('#reply-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('#reply-error', '');
      const body = $('#reply-body').value.trim();
      if (!body) return showError('#reply-error', 'Write a reply first.');
      if (body.length > 2000) return showError('#reply-error', 'Replies are limited to 2000 characters.');
      const btn = form.querySelector('button[type=submit]');
      setBusy(btn, true, 'Sending…');
      try {
        await api('POST', `/api/admin/messages/${sel.customer.id}/reply`, { body });
        toast('Reply sent to the customer.', 'ok');
        await A.load('messages', true);
        A.render();
      } catch (err) {
        showError('#reply-error', err.message);
        setBusy(btn, false);
      }
    });
  };

  /* ================================================================== */
  /* PROMOS                                                              */
  /* ================================================================== */
  A.views.promos = function (root, data) {
    const promos = data.promos || [];
    root.innerHTML = `<h1>Promo codes</h1>
      <p class="muted">Create bonus codes customers can redeem once in their Wallet. The bonus goes straight into their wallet balance.</p>
      <div class="card mt-3">
        <div class="card-title"><h3>Create a promo code</h3></div>
        <div id="promo-create-error"></div>
        <form id="promo-create" class="form-grid mt-2" novalidate>
          <div class="field"><label for="promo-new-code">Code</label><input id="promo-new-code" class="input mono" type="text" maxlength="20" placeholder="e.g. WELCOME10" autocapitalize="characters" autocomplete="off"></div>
          <div class="field"><label for="promo-new-amount">Bonus amount (₦)</label><div class="input-group"><span class="prefix">₦</span><input id="promo-new-amount" class="input" type="number" inputmode="numeric" min="50" max="50000" step="1" placeholder="500"></div></div>
          <div class="field"><label for="promo-new-max">Maximum uses</label><input id="promo-new-max" class="input" type="number" inputmode="numeric" min="1" max="10000" step="1" value="50"></div>
          <div class="field"><label for="promo-new-expiry">Expiry date (optional)</label><input id="promo-new-expiry" class="input" type="date"></div>
          <div class="span2"><button class="btn" type="submit">${icon('plus')} Create promo code</button></div>
        </form>
        <p class="small muted mt-2">Code: 3–20 letters, numbers, dashes or underscores. Bonus: ₦50–₦50,000. Each customer can redeem a code only once. Expiry is end of the chosen day.</p>
      </div>
      <div class="section-head"><div><h2>Existing codes</h2></div></div>
      <div id="promo-list">
        ${promos.length ? promos.map((p) => `<article class="item-card">
          <div class="row between wrap">
            <div>
              <b class="mono" style="font-size:1.05rem">${esc(p.code)}</b>
              <span class="badge ${p.active ? 'delivered' : 'neutral'}">${p.active ? 'Active' : 'Paused'}</span>
              <div class="small muted mt-1">Bonus ${esc(fmtKobo(p.amountKobo))} · used ${p.usedCount}/${p.maxUses} · ${p.redemptions || 0} redemption${(p.redemptions || 0) === 1 ? '' : 's'} · ${p.expiresAt ? 'expires ' + esc(fmtDate(p.expiresAt)) : 'no expiry'}</div>
            </div>
            <div class="row wrap">
              <button class="btn btn-soft btn-sm" type="button" data-promo="${p.id}" data-promo-act="toggle">${p.active ? 'Pause' : 'Activate'}</button>
              <button class="btn btn-danger btn-sm" type="button" data-promo="${p.id}" data-promo-act="delete">Delete</button>
            </div>
          </div>
        </article>`).join('') : `<div class="empty"><div class="big-ico">${icon('gift')}</div><b>No promo codes yet</b><p class="small">Create your first code above — e.g. WELCOME100 for a ₦100 welcome bonus.</p></div>`}
      </div>`;

    const form = $('#promo-create');
    const btn = form.querySelector('button[type=submit]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('#promo-create-error', '');
      const code = $('#promo-new-code').value.trim().toUpperCase();
      const amount = money($('#promo-new-amount').value);
      const maxUsesRaw = $('#promo-new-max').value.trim();
      const maxUses = maxUsesRaw === '' ? 50 : Number(maxUsesRaw);
      const expiry = $('#promo-new-expiry').value;
      if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return showError('#promo-create-error', 'Promo code must be 3 to 20 characters: letters, numbers, dashes or underscores.');
      if (!Number.isInteger(amount) || amount < 50 || amount > 50000) return showError('#promo-create-error', 'Bonus amount must be a whole naira value from ₦50 to ₦50,000.');
      if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000) return showError('#promo-create-error', 'Usage limit must be a whole number from 1 to 10,000.');
      let expiresAt;
      if (expiry) {
        expiresAt = new Date(expiry + 'T23:59:59').getTime();
        if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return showError('#promo-create-error', 'The expiry date must be in the future.');
      }
      setBusy(btn, true, 'Creating…');
      try {
        const res = await api('POST', '/api/admin/promos', { code, amountNaira: amount, maxUses, expiresAt });
        toast(res.message || `Promo code ${code} created.`, 'ok');
        A.reload();
      } catch (err) {
        showError('#promo-create-error', err.message);
        setBusy(btn, false);
      }
    });

    $('#promo-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-promo]');
      if (!b) return;
      const p = promos.find((x) => String(x.id) === b.dataset.promo);
      if (!p) return;
      const act = b.dataset.promoAct;
      if (act === 'delete') {
        const ok = await confirmDialog({ title: 'Delete this promo code?', message: `${p.code} will stop working immediately. Customers who already redeemed it keep their bonus.`, confirmText: 'Delete code', danger: true });
        if (!ok) return;
      }
      setBusy(b, true, 'Saving…');
      try {
        await api('POST', `/api/admin/promos/${p.id}/action`, { action: act });
        toast(act === 'delete' ? `Promo code ${p.code} deleted.` : `Promo code ${p.code} ${act === 'toggle' && p.active ? 'paused' : 'activated'}.`, 'ok');
        A.reload();
      } catch (err) {
        toast(err.message, 'err');
        setBusy(b, false);
      }
    });
  };

  /* ================================================================== */
  /* SETTINGS                                                            */
  /* ================================================================== */
  A.views.settings = function (root, data) {
    const s = data.settings || {};
    root.innerHTML = `<h1>Settings</h1>
      <p class="muted">Shop details shown to customers, fees, the announcement banner and your admin password.</p>
      <div class="wallet-grid mt-3">
        <div class="card">
          <div class="card-title"><h3>Shop settings</h3></div>
          <div id="settings-error"></div>
          <form id="settings-form" class="form-grid mt-2" novalidate>
            <div class="field"><label for="set-bank">Bank name</label><input id="set-bank" class="input" maxlength="60" value="${esc(s.bankName || '')}" required></div>
            <div class="field"><label for="set-accname">Account name</label><input id="set-accname" class="input" maxlength="80" value="${esc(s.accountName || '')}" required></div>
            <div class="field"><label for="set-accno">Account number</label><input id="set-accno" class="input" inputmode="numeric" maxlength="10" value="${esc(s.accountNumber || '')}" required></div>
            <div class="field"><label for="set-fee">Electricity service fee (%)</label><input id="set-fee" class="input" type="number" min="0" max="20" step="0.01" value="${esc(String(s.electricityFeePercent == null ? 2 : s.electricityFeePercent))}"></div>
            <div class="field"><label for="set-email">Support email</label><input id="set-email" class="input" type="email" maxlength="120" value="${esc(s.supportEmail || '')}" required></div>
            <div class="field"><label for="set-phone">Support phone (optional)</label><input id="set-phone" class="input" maxlength="30" value="${esc(s.supportPhone || '')}"></div>
            <div class="field span2">
              <label for="set-announce">Announcement banner (optional)</label>
              <textarea id="set-announce" class="input" maxlength="240" placeholder="e.g. Bank transfers are confirmed within 10 minutes.">${esc(s.announcement || '')}</textarea>
              <span class="hint">Shown at the top of the shop until the customer dismisses it. Leave empty for no banner.</span>
            </div>
            <div class="span2"><button class="btn" type="submit">Save settings</button></div>
          </form>
          <p class="small muted mt-2">Bank details are shown to customers when they request a wallet top-up. The electricity fee is added to every token purchase and shown to customers before they pay.</p>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-title"><h3>Change admin password</h3></div>
            <div id="pwd-error"></div>
            <form id="pwd-form" class="stack mt-2" novalidate>
              <div class="field"><label for="pwd-current">Current password</label><input id="pwd-current" class="input" type="password" autocomplete="current-password"></div>
              <div class="field"><label for="pwd-new">New password</label><input id="pwd-new" class="input" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>
              <div class="field"><label for="pwd-confirm">Confirm new password</label><input id="pwd-confirm" class="input" type="password" autocomplete="new-password"></div>
              <button class="btn" type="submit">Update password</button>
            </form>
            <p class="small muted mt-2">Changing the password signs out every other admin session.</p>
          </div>
          <div class="card">
            <div class="card-title"><h3>Owner account</h3></div>
            <div class="kv"><span class="k">Name</span><span class="v">${esc(A.me.owner.name)}</span></div>
            <div class="kv"><span class="k">Email</span><span class="v">${esc(A.me.owner.email)}</span></div>
            <div class="kv"><span class="k">Phone</span><span class="v">${esc(A.me.owner.phone)}</span></div>
          </div>
        </div>
      </div>`;

    const sForm = $('#settings-form');
    const sBtn = sForm.querySelector('button[type=submit]');
    sForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('#settings-error', '');
      const bankName = $('#set-bank').value.trim();
      const accountName = $('#set-accname').value.trim();
      const accountNumber = $('#set-accno').value.replace(/\s/g, '');
      const fee = Number($('#set-fee').value);
      const supportEmail = $('#set-email').value.trim();
      const supportPhone = $('#set-phone').value.trim();
      const announcement = $('#set-announce').value.trim();
      if (bankName.length < 2) return showError('#settings-error', 'Enter the bank name (2 to 60 characters).');
      if (accountName.length < 2) return showError('#settings-error', 'Enter the account name (2 to 80 characters).');
      if (!/^\d{10}$/.test(accountNumber)) return showError('#settings-error', 'The account number must be exactly 10 digits.');
      if (!Number.isFinite(fee) || fee < 0 || fee > 20) return showError('#settings-error', 'Electricity fee must be between 0% and 20%.');
      if (!V.validEmail(supportEmail)) return showError('#settings-error', 'Enter a valid support email address.');
      if (supportPhone && (supportPhone.length < 7 || supportPhone.length > 30)) return showError('#settings-error', 'Support phone should be 7 to 30 characters, or empty.');
      if (announcement.length > 240) return showError('#settings-error', 'The announcement is limited to 240 characters.');
      setBusy(sBtn, true, 'Saving…');
      try {
        const res = await api('POST', '/api/admin/settings', { bankName, accountName, accountNumber, supportEmail, supportPhone, electricityFeePercent: fee, announcement });
        toast(res.message || 'Settings saved.', 'ok');
        A.reload();
      } catch (err) {
        showError('#settings-error', err.message);
        setBusy(sBtn, false);
      }
    });

    const pForm = $('#pwd-form');
    const pBtn = pForm.querySelector('button[type=submit]');
    pForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('#pwd-error', '');
      const currentPassword = $('#pwd-current').value;
      const newPassword = $('#pwd-new').value;
      const confirm = $('#pwd-confirm').value;
      if (!currentPassword) return showError('#pwd-error', 'Enter your current password.');
      if (newPassword.length < 8) return showError('#pwd-error', 'Use a new admin password of at least 8 characters.');
      if (newPassword !== confirm) return showError('#pwd-error', 'The two new passwords do not match.');
      if (newPassword === currentPassword) return showError('#pwd-error', 'Choose a new password that is different from the current one.');
      setBusy(pBtn, true, 'Updating…');
      try {
        const res = await api('POST', '/api/admin/password', { currentPassword, newPassword });
        toast(res.message || 'Admin password updated.', 'ok');
        pForm.reset();
        setBusy(pBtn, false);
      } catch (err) {
        showError('#pwd-error', err.message);
        setBusy(pBtn, false);
      }
    });
  };
})();
