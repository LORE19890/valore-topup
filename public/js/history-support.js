/* Valore Top Up — History and Support views */
(function (V) {
  'use strict';
  const { $, esc, icon, fmtDate, fmtShort, state } = V;

  /* ================================================================== */
  /* HISTORY                                                             */
  /* ================================================================== */
  function filteredTransactions() {
    const txs = (state.overview && state.overview.transactions) || [];
    const q = state.historySearch.trim().toLowerCase();
    const type = state.historyType;
    return txs.filter((tx) => {
      if (type && tx.type !== type) return false;
      if (!q) return true;
      const hay = [
        tx.id, 'tx-' + tx.id, tx.type, V.TYPE_LABEL[tx.type] || '', tx.description || '', tx.status,
        tx.amountKobo != null ? (tx.amountKobo / 100).toFixed(2) : '',
        ...Object.values(tx.details || {}),
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function paintHistoryList() {
    const box = $('#hist-list');
    if (!box) return;
    const txs = filteredTransactions();
    if (!txs.length) {
      const any = ((state.overview && state.overview.transactions) || []).length > 0;
      box.innerHTML = `<div class="empty">
        <div class="big-ico">${icon('history')}</div>
        <b>${any ? 'No transactions match your search' : 'No transactions yet'}</b>
        <p class="small">${any ? 'Try a different word, or clear the search and type filters.' : 'Your purchases, gift-card sales, wallet top-ups and bonuses will appear here.'}</p>
        ${any ? '' : `<div class="mt-2"><button class="btn btn-sm" type="button" data-nav="shop">Go to the shop</button></div>`}
      </div>`;
      return;
    }
    box.innerHTML = txs.map((tx) => V.txCard(tx)).join('');
  }

  V.views.history = function (el) {
    const a = V.acct();
    if (!a) {
      el.innerHTML = V.signInPrompt('Sign in to see your history', 'Your orders, gift-card sales, wallet top-ups and receipts are kept here.');
      return;
    }
    const typeOpts = ['<option value="">All types</option>'].concat(
      Object.keys(V.TYPE_LABEL).map((t) => `<option value="${t}" ${state.historyType === t ? 'selected' : ''}>${esc(V.TYPE_LABEL[t])}</option>`)
    ).join('');

    el.innerHTML = `<div class="row between wrap mb-3">
        <div><h1>History</h1><p class="muted">Every purchase, gift-card sale and wallet movement on your account.</p></div>
        <button class="btn btn-soft btn-sm" type="button" id="export-csv">${icon('download')} Export CSV</button>
      </div>
      <div class="card flat mb-3">
        <div class="form-grid">
          <div class="field"><label for="hist-search">Search</label><input id="hist-search" class="input" type="search" placeholder="Search by description, status, reference…" value="${esc(state.historySearch)}"></div>
          <div class="field"><label for="hist-type">Type</label><select id="hist-type" class="input">${typeOpts}</select></div>
        </div>
      </div>
      <div id="hist-list"></div>`;

    paintHistoryList();

    $('#hist-search').addEventListener('input', (e) => {
      state.historySearch = e.target.value;
      paintHistoryList();
    });
    $('#hist-type').addEventListener('change', (e) => {
      state.historyType = e.target.value;
      paintHistoryList();
    });
    $('#export-csv').addEventListener('click', () => {
      const txs = filteredTransactions();
      if (!txs.length) { V.toast('There is nothing to export yet.', 'err'); return; }
      V.exportTransactionsCsv(txs);
      V.toast(`Exported ${txs.length} transaction${txs.length === 1 ? '' : 's'} as CSV.`, 'ok');
    });

    // Refresh quietly so a status changed by the owner (e.g. delivered) shows up.
    V.api('GET', '/api/me/overview').then((o) => {
      const before = JSON.stringify((state.overview && state.overview.transactions) || []);
      const after = JSON.stringify(o.transactions || []);
      state.overview = o;
      if (o.account) V.updateAccount(o.account);
      if (before !== after && state.view === 'history') paintHistoryList();
    }).catch(() => {});
  };

  /* ================================================================== */
  /* SUPPORT                                                             */
  /* ================================================================== */
  function paintMessages() {
    const list = $('#msg-list');
    if (!list) return;
    const msgs = state.messages || [];
    if (!msgs.length) {
      list.innerHTML = `<div class="empty" style="padding:22px 14px"><b>No messages yet</b><p class="small">Write a message below and the shop owner will see it here.</p></div>`;
      return;
    }
    list.innerHTML = msgs.map((m) => {
      const mine = m.sender === 'customer';
      return `<div class="msg ${mine ? 'customer' : 'owner'}">
        <span class="meta">${mine ? 'You' : 'Valore shop'} · ${esc(fmtShort(m.createdAt))}</span>${esc(m.body)}
      </div>`;
    }).join('');
    list.scrollTop = list.scrollHeight;
  }
  V.paintMessages = paintMessages;

  async function fetchMessages(silent) {
    try {
      const res = await V.api('GET', '/api/me/messages');
      state.messages = res.messages || [];
      if (state.view === 'support' && V.isCustomer()) paintMessages();
    } catch (e) {
      if (!silent) V.toast(e.message, 'err');
      if (e.status === 401 || e.status === 403) { state.messages = null; }
    }
  }
  V.fetchMessages = fetchMessages;

  V.views.support = function (el) {
    const s = state.boot.settings;
    const a = V.acct();

    el.innerHTML = `<h1>Support</h1>
      <p class="muted">Questions about a payment or an order? Send a message — the shop owner replies in this thread.</p>
      <div class="wallet-grid mt-3">
        <div class="card">
          <div class="card-title"><h3>Contact the shop</h3></div>
          <div class="kv"><span class="k">Email</span><span class="v"><a href="mailto:${esc(s.supportEmail)}">${esc(s.supportEmail)}</a></span></div>
          ${s.supportPhone ? `<div class="kv"><span class="k">Phone</span><span class="v">${esc(s.supportPhone)}</span></div>` : ''}
          <div class="kv"><span class="k">Replies</span><span class="v">In this message thread</span></div>
          <p class="small muted mt-2">For your safety, never send your password or transaction PIN in a message. The shop will never ask for them. If you did not recognise a wallet deduction, message the shop with the transaction reference (TX-…) and the owner will check it.</p>
          <div class="mt-3"><a class="btn btn-sm btn-ghost" href="/admin">${icon('shield')} Staff / owner console</a></div>
        </div>
        <div class="card">
          <div class="card-title"><h3>Messages</h3>${a ? `<button class="btn btn-sm btn-soft" type="button" id="msg-refresh">${icon('refresh')} Refresh</button>` : ''}</div>
          ${a ? `<div class="msg-list" id="msg-list" aria-live="polite"></div>
            <form id="msg-form" class="stack mt-2" novalidate>
              <div class="field"><label for="msg-body">New message</label><textarea id="msg-body" class="input" maxlength="2000" placeholder="Type your message…">${esc(state.supportDraft)}</textarea></div>
              <div id="msg-error"></div>
              <button class="btn" type="submit">${icon('send')} Send message</button>
            </form>`
          : `<div class="empty">
              <div class="big-ico">${icon('support')}</div>
              <b>Sign in to message the shop</b>
              <p class="small">Your conversation is private to your account.</p>
              <div class="mt-2"><button class="btn" type="button" data-auth="login">Log in</button> <button class="btn btn-ghost" type="button" data-auth="signup">Create account</button></div>
            </div>`}
        </div>
      </div>`;

    if (!a) return;
    paintMessages();

    const form = $('#msg-form');
    const body = $('#msg-body');
    body.addEventListener('input', () => { state.supportDraft = body.value; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      V.showError('#msg-error', '');
      const text = body.value.trim();
      if (!text) return V.showError('#msg-error', 'Write a message first.');
      if (text.length > 2000) return V.showError('#msg-error', 'Messages are limited to 2000 characters.');
      const btn = form.querySelector('button[type=submit]');
      V.setBusy(btn, true, 'Sending…');
      try {
        await V.api('POST', '/api/me/messages', { body: text });
        body.value = '';
        state.supportDraft = '';
        V.setBusy(btn, false);
        await fetchMessages(false);
        V.toast('Message sent to the shop.', 'ok');
      } catch (err) {
        V.showError('#msg-error', err.message);
        V.setBusy(btn, false);
      }
    });
    const refreshBtn = $('#msg-refresh');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        V.setBusy(refreshBtn, true, 'Refreshing…');
        await fetchMessages(false);
        V.setBusy(refreshBtn, false);
        V.toast('Messages refreshed.');
      });
    }

    // Load the thread if it was not loaded yet, then poll while this view is open.
    if (state.messages === null) fetchMessages(false).then(() => {
      const list = $('#msg-list');
      if (list && !(state.messages || []).length) paintMessages();
    });
    V.stopPoll();
    state.pollTimer = setInterval(() => {
      if (state.view === 'support' && V.isCustomer()) fetchMessages(true);
      else V.stopPoll();
    }, 15000);
  };
})(window.V);
