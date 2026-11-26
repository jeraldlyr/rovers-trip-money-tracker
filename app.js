/* Rovers Trip Money: front end (no build step, no dependencies). */
(() => {
  'use strict';

  const CFG = window.ROVERS_CONFIG || {};
  const QS = new URLSearchParams(location.search);
  const DEMO = QS.has('demo') || !CFG.API_URL;
  const NS = DEMO ? 'rtm.demo.' : 'rtm.';
  const TZ = 'Asia/Singapore';

  /* ------------------------------------------------------------------ utils */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
    del(k) { try { localStorage.removeItem(NS + k); } catch { /* ignore */ } },
  };
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const sum = (arr, f) => r2(arr.reduce((a, x) => a + (Number(f(x)) || 0), 0));
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const enc = encodeURIComponent;

  const fmtCache = {};
  function money(n, cur, sign) {
    cur = cur || homeCur();
    const k = cur + (sign ? '+' : '');
    try {
      fmtCache[k] = fmtCache[k] || new Intl.NumberFormat('en-SG', { style: 'currency', currency: cur, signDisplay: sign ? 'exceptZero' : 'auto' });
      let s = fmtCache[k].format(Number(n) || 0);
      if (cur === 'SGD') s = s.replace('$', 'S$');
      return s;
    } catch {
      return cur + ' ' + (Number(n) || 0).toFixed(2);
    }
  }
  function fmtDate(iso, opts) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(iso || '')) return iso || '';
    return new Intl.DateTimeFormat('en-SG', Object.assign({ timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }, opts || {}))
      .format(new Date(iso.slice(0, 10) + 'T00:00:00Z'));
  }
  function fmtRange(a, b) {
    if (!a && !b) return '';
    const o = { weekday: undefined, day: 'numeric', month: 'short', year: 'numeric' };
    return [a && fmtDate(a, o), b && fmtDate(b, o)].filter(Boolean).join(' – ');
  }
  function ago(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' d ago';
  }

  /* ------------------------------------------------------------------ icons */
  const P = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 12 4 4-4 4"/><path d="M21 16H7"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 4v5h-5"/>',
    clip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    out: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
    in: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    mtn: '<path d="m3 20 7-11 4 6 2-3 5 8Z"/><circle cx="17" cy="6" r="2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    dl: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
  const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="var(--blue)"/><path d="M8 46 24 24l9 12 7-8 16 18Z" fill="var(--sky)"/><circle cx="46" cy="18" r="6" fill="#fff"/></svg>';
  const RIDGE = '<svg class="ridge" viewBox="0 0 1200 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44V30l90-16 70 12 110-24 90 20 80-10 120 22 90-18 110 14 90-20 100 18 90-8 80 12 80-6v48Z" fill="var(--ridge)" opacity=".55"/><path d="M0 44V36l120-10 100 8 130-16 110 14 120-8 100 10 140-14 110 12 120-6 150 12v16Z" fill="var(--bg)"/></svg>';

  /* ------------------------------------------------------------------ api */
  async function api(action, payload) {
    if (DEMO) return window.RoversDemo.call(action, payload || {});
    let res;
    try {
      res = await fetch(CFG.API_URL, {
        method: 'POST', redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload: payload || {} }),
      });
    } catch {
      throw Object.assign(new Error("Can't reach the server. Check your connection and try again."), { code: 'NET' });
    }
    let j;
    try { j = await res.json(); } catch {
      throw new Error('The server sent an unexpected reply. Check API_URL in config.js and that the Apps Script web app is deployed with access for "Anyone".');
    }
    if (!j.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { code: j.code });
    return j.data;
  }

  /* ------------------------------------------------------------------ state */
  const st = { tripId: null, data: null, lastFetch: 0, syncing: false, routeKey: '', rendered: false, view: null, filters: null };
  const sessions = () => LS.get('sessions', {});
  const session = (id) => sessions()[id] || null;
  function setSession(id, s) { const all = sessions(); if (s) all[id] = s; else delete all[id]; LS.set('sessions', all); }
  const isT = () => st.data && st.data.me.role === 'treasurer';
  const me = () => (st.data ? st.data.me.name : '');
  const homeCur = () => (st.data && st.data.settings.homeCurrency) || 'SGD';
  const treasurerName = () => ((st.data && st.data.members.find((m) => m.role === 'Treasurer')) || {}).name || 'the treasurer';
  function foreignCurrencies() {
    const raw = (st.data && st.data.settings.currencies) || '';
    return raw.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean).map((s) => {
      const m = s.match(/^([A-Za-z]{3})\s*[=:]?\s*([\d.,]*)$/);
      return m ? { code: m[1].toUpperCase(), rate: parseFloat(m[2].replace(/,/g, '')) || 0 } : null;
    }).filter((c) => c && c.code !== homeCur());
  }

  /* ------------------------------------------------------------------ maths */
  function calc(d) {
    const live = d.entries.filter((e) => e.status !== 'Rejected');
    const approved = live.filter((e) => e.status === 'Approved');
    const of = (list, type) => list.filter((e) => e.type === type);
    const income = sum(of(live, 'Income'), (e) => e.home);
    const expense = sum(of(live, 'Expense'), (e) => e.home);
    const pendingExp = sum(of(live, 'Expense').filter((e) => e.status === 'Pending'), (e) => e.home);
    const pending = live.filter((e) => e.status === 'Pending');
    const tName = (d.members.find((m) => m.role === 'Treasurer') || {}).name;

    const names = d.members.map((m) => m.name);
    live.forEach((e) => { [e.person, e.to].forEach((n) => { if (n && !names.includes(n)) names.push(n); }); });
    const net = (list, n) => r2(
      sum(list.filter((e) => e.type === 'Income' && e.person === n), (e) => e.home)
      + sum(list.filter((e) => e.type === 'Transfer' && e.to === n), (e) => e.home)
      - sum(list.filter((e) => e.type === 'Expense' && e.person === n), (e) => e.home)
      - sum(list.filter((e) => e.type === 'Transfer' && e.person === n), (e) => e.home));
    const people = names.map((n) => {
      const m = d.members.find((x) => x.name === n);
      const all = net(live, n), ok = net(approved, n);
      const isTr = n === tName;
      return {
        name: n, role: m ? m.role : 'Former OT', isTr,
        paid: sum(live.filter((e) => e.type === 'Expense' && e.person === n), (e) => e.home),
        collected: sum(live.filter((e) => e.type === 'Income' && e.person === n), (e) => e.home),
        reimbursed: sum(live.filter((e) => e.type === 'Transfer' && e.to === n), (e) => e.home),
        handedOver: sum(live.filter((e) => e.type === 'Transfer' && e.person === n), (e) => e.home),
        net: all,
        owed: isTr ? 0 : Math.max(0, -all),
        owedApproved: isTr ? 0 : Math.max(0, -ok),
        holding: isTr ? 0 : Math.max(0, all),
        entries: live.filter((e) => e.person === n || e.to === n),
      };
    });
    const tr = people.find((p) => p.isTr);

    const cats = d.budget.map((b) => ({ category: b.category, planned: b.planned, spent: 0, pending: 0 }));
    of(live, 'Expense').forEach((e) => {
      let c = cats.find((x) => x.category === e.category);
      if (!c) { c = { category: e.category || 'Uncategorised', planned: 0, spent: 0, pending: 0, extra: true }; cats.push(c); }
      c.spent = r2(c.spent + e.home);
      if (e.status === 'Pending') c.pending = r2(c.pending + e.home);
    });

    const fees = d.participants.map((p) => {
      const paid = sum(of(live, 'Income').filter((e) => e.participant === p.name), (e) => e.home);
      return { name: p.name, fee: p.fee, paid, left: r2(Math.max(0, p.fee - paid)), status: paid >= p.fee - 0.005 && p.fee > 0 ? 'paid' : paid > 0 ? 'part' : 'unpaid' };
    });

    return {
      income, expense, remaining: r2(income - expense), pendingExp, pending,
      people, tr, cashHeld: tr ? tr.net : 0,
      owedTotal: sum(people, (p) => p.owed), owedPeople: people.filter((p) => p.owed > 0.004),
      holdingPeople: people.filter((p) => p.holding > 0.004),
      cats, planned: sum(d.budget, (b) => b.planned),
      fees, expectedFees: sum(fees, (f) => f.fee), feesPaid: sum(fees, (f) => Math.min(f.fee, f.paid)),
      feesDone: fees.filter((f) => f.status === 'paid').length,
    };
  }

  /* ------------------------------------------------------------------ chrome */
  const app = $('#app');
  function toast(msg, isErr) {
    const t = $('#toast');
    t.innerHTML = `<div class="toast${isErr ? ' err' : ''}">${esc(msg)}</div>`;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.innerHTML = ''; }, isErr ? 6000 : 3000);
  }
  function renderBanner() {
    const b = $('#banner');
    if (!DEMO) { b.innerHTML = ''; return; }
    b.innerHTML = `<div class="banner">Demo mode: sample data, saved only in this browser. ${CFG.API_URL
      ? `<a href="${esc(location.pathname)}">Exit demo</a>`
      : 'Set <code>API_URL</code> in config.js to go live.'} · <a href="#" data-act="reset-demo">Reset demo</a></div>`;
  }
  function renderTopbar(tripId, sub) {
    const tb = $('#topbar'), nav = $('#botnav');
    if (!tripId || !st.data) {
      tb.innerHTML = `<div class="wrap"><a class="brand" href="#/">${LOGO}<span><b>Rovers Trip Money</b><small>${esc(CFG.CLUB_NAME || 'NUS Rovers')}</small></span></a></div>`;
      nav.hidden = true; document.body.classList.remove('has-nav');
      return;
    }
    const base = '#/t/' + enc(tripId);
    const items = [
      ['', 'Overview', 'home'], ['ledger', 'Ledger', 'list'], ['add', 'Add', 'plus'],
      ['settle', 'Settle up', 'swap'], ['setup', isT() ? 'Setup' : 'Trip', 'cog'],
    ];
    const cur = sub === 'edit' ? 'add' : sub === 'fees' ? '' : sub;
    tb.innerHTML = `<div class="wrap">
      <a class="brand" href="${base}">${LOGO}<span><b>${esc(st.data.trip.name)}</b><small>${esc(me())} · ${isT() ? 'Treasurer' : 'OT'}</small></span></a>
      <nav class="tabs" aria-label="Trip sections">${items.map(([k, l, i]) => `<a href="${base}${k ? '/' + k : ''}" class="${k === 'add' ? 'add' : ''}" ${cur === k ? 'aria-current="page"' : ''}>${icon(i)}${l}</a>`).join('')}</nav>
      <button class="iconbtn${st.syncing ? ' spin' : ''}" id="syncbtn" data-act="refresh" title="Refresh${st.lastFetch ? ' (updated ' + ago(st.lastFetch) + ')' : ''}" aria-label="Refresh">${icon('refresh')}</button>
    </div>`;
    nav.innerHTML = items.map(([k, l, i]) => k === 'add'
      ? `<a href="${base}/add" class="add" ${cur === k ? 'aria-current="page"' : ''}><span class="plus">${icon('plus')}</span><span class="lbl">Add</span></a>`
      : `<a href="${base}${k ? '/' + k : ''}" ${cur === k ? 'aria-current="page"' : ''}>${icon(i)}${l}</a>`).join('');
    nav.hidden = false; document.body.classList.add('has-nav');
  }
  function setSyncing(on) {
    st.syncing = on;
    const b = $('#syncbtn');
    if (b) b.classList.toggle('spin', on);
  }

  /* ------------------------------------------------------------------ router */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '').split('#')[0];
    const [path, qs] = h.split('?');
    return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(qs || '') };
  }

  async function route() {
    closeSheet();
    renderBanner();
    const { parts, q } = parseHash();
    const key = location.hash;
    if (key !== st.routeKey) { st.routeKey = key; st.rendered = false; window.scrollTo(0, 0); }
    if (!parts.length) { st.tripId = null; renderTopbar(); return viewHome(); }
    if (parts[0] === 'new') { st.tripId = null; renderTopbar(); return viewNewTrip(); }
    if (parts[0] === 't' && parts[1]) {
      const id = parts[1];
      if (!session(id)) { st.tripId = null; st.data = null; renderTopbar(); return viewLogin(id); }
      return tripRoute(id, parts[2] || '', parts[3], q);
    }
    location.hash = '#/';
  }

  async function tripRoute(id, sub, arg, q) {
    if (st.tripId !== id) {
      st.tripId = id; st.data = LS.get('cache.' + id, null); st.lastFetch = 0; st.filters = null;
    }
    st.view = { sub, arg, q };
    renderTopbar(id, sub);
    if (st.data) renderView();
    else app.innerHTML = '<div class="loading"><div class="dot"></div>Loading trip…</div>';
    if (!st.data || Date.now() - st.lastFetch > 20000) await refresh();
  }

  async function refresh(force) {
    const id = st.tripId, s = session(id);
    if (!id || !s || (st.syncing && !force)) return;
    setSyncing(true);
    try {
      const d = await api('getTrip', { token: s.token });
      if (st.tripId !== id) return;
      st.data = d; st.lastFetch = Date.now();
      LS.set('cache.' + id, d);
      renderTopbar(id, st.view.sub);
      // Don't wipe a form the user is filling in.
      const formView = ['add', 'edit', 'setup'].includes(st.view.sub);
      if (!(formView && st.rendered)) renderView();
      else if (st.view.sub === 'setup' && !isT()) renderView();
    } catch (e) {
      if (e.code === 'AUTH') { signOut(id, e.message); return; }
      if (!st.data) app.innerHTML = errorBox(e.message, true);
      else toast(e.message, true);
    } finally {
      setSyncing(false);
    }
  }

  function renderView() {
    const { sub, arg, q } = st.view;
    const views = { '': viewOverview, ledger: viewLedger, add: viewEntryForm, edit: viewEntryForm, settle: viewSettle, fees: viewFees, setup: viewSetup };
    (views[sub] || viewOverview)(arg, q);
    st.rendered = true;
    // Jump to in-page anchors like .../setup#budget
    const m = location.hash.match(/^#[^#]+#([\w-]+)$/);
    if (m) { const t = document.getElementById(m[1]); if (t) t.scrollIntoView({ block: 'start' }); }
  }

  function signOut(id, msg) {
    setSession(id, null);
    LS.del('cache.' + id);
    if (st.tripId === id) { st.tripId = null; st.data = null; }
    if (msg) LS.set('flash', msg);
    const target = '#/t/' + enc(id);
    if (location.hash === target) route(); else location.hash = target;
  }

  const errorBox = (msg, retry) => `<main><div class="wrap"><div class="card"><div class="empty"><b>Something went wrong</b>${esc(msg)}${retry ? '<p><button class="btn" data-act="refresh">Try again</button></p>' : ''}</div></div></div></main>`;

  /* ================================================================== HOME */
  async function viewHome() {
    const showAll = LS.get('showArchived', false);
    app.innerHTML = `<section class="hero"><div class="wrap"><h1>Trip money, sorted.</h1>
      <p class="sub">Log trip income and expenses, keep the budget current, and see who the treasurer needs to pay back.</p></div>${RIDGE}</section>
      <main><div class="wrap"><div class="pagehead"><div><h1>Trips</h1><p>Pick your trip to sign in.</p></div>
      <a class="btn primary" href="#/new">${icon('plus')}New trip</a></div>
      <div id="triplist" class="trips">${[1, 2].map(() => '<div class="skel" style="height:78px"></div>').join('')}</div>
      <p class="foot"><label class="check" style="justify-content:center"><input type="checkbox" id="showall" ${showAll ? 'checked' : ''}> Show archived trips</label></p></div></main>`;
    $('#showall').onchange = (e) => { LS.set('showArchived', e.target.checked); viewHome(); };
    try {
      const { trips } = await api('listTrips', { all: showAll });
      LS.set('trips', trips);
      const box = $('#triplist');
      if (!box) return;
      const sess = sessions();
      box.innerHTML = trips.length ? trips.map((t) => `<a class="trip" href="#/t/${enc(t.id)}">
          <span class="flag">${icon('mtn')}</span>
          <span><b>${esc(t.name)}</b><span>${t.status === 'Archived' ? 'Archived · ' : ''}${sess[t.id] ? 'Signed in as ' + esc(sess[t.id].name) : 'Created ' + esc(fmtDate(t.createdAt, { weekday: undefined, year: 'numeric' }))}</span></span>
          <span class="go">${icon('chev')}</span></a>`).join('')
        : `<div class="card"><div class="empty"><b>No trips yet</b>Press “New trip” to set one up. You'll need the admin passcode.</div></div>`;
    } catch (e) {
      const box = $('#triplist');
      if (box) box.innerHTML = `<div class="note red">${esc(e.message)}</div>`;
    }
  }

  /* ================================================================== NEW TRIP */
  function viewNewTrip() {
    const trips = LS.get('trips', []);
    app.innerHTML = `<main><div class="wrap formcard"><div class="pagehead"><div><h1>Set up a new trip</h1>
      <p>Creates a fresh spreadsheet and receipts folder for this trip.</p></div></div>
      <form class="card" id="newtrip"><div class="body form">
        <div class="field"><label for="nt-name">Trip name</label><input class="input" id="nt-name" name="name" required maxlength="80" placeholder="e.g. Winter 2026: Seoul & Sokcho"></div>
        <div class="row2"><div class="field"><label for="nt-s">Start date</label><input class="input" type="date" id="nt-s" name="startDate"></div>
          <div class="field"><label for="nt-e">End date</label><input class="input" type="date" id="nt-e" name="endDate"></div></div>
        <div class="row2"><div class="field"><label for="nt-h">Home currency</label><input class="input" id="nt-h" name="homeCurrency" value="SGD" maxlength="3" required></div>
          <div class="field"><label for="nt-c">Trip currency and rate</label><input class="input" id="nt-c" name="currencies" placeholder="e.g. KRW=1050"><span class="help">1 home currency = how many of the trip currency. You can change this later.</span></div></div>
        <div class="field"><label for="nt-t">Treasurer's name</label><input class="input" id="nt-t" name="treasurerName" required maxlength="60"></div>
        <div class="field"><label for="nt-m">Other OT members</label><textarea class="input" id="nt-m" name="members" placeholder="One name per line"></textarea></div>
        <div class="row2"><div class="field"><label for="nt-ot">OT passcode</label><input class="input" id="nt-ot" name="otPasscode" required minlength="4" autocomplete="off"><span class="help">Shared with the whole OT.</span></div>
          <div class="field"><label for="nt-tr">Treasurer passcode</label><input class="input" id="nt-tr" name="treasurerPasscode" required minlength="4" autocomplete="off"><span class="help">Only for the treasurer. Must be different.</span></div></div>
        ${trips.length ? `<div class="field"><label for="nt-copy">Reuse budget categories from</label><select class="input" id="nt-copy" name="copyFromTripId"><option value="">Start fresh (default categories)</option>${trips.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select>
          <label class="check"><input type="checkbox" name="copyAmounts"> Also copy the planned amounts</label></div>` : ''}
        <label class="check"><input type="checkbox" name="requireApproval" checked> Expenses logged by OT need the treasurer's approval</label>
        <div class="field"><label for="nt-a">Admin passcode</label><input class="input" type="password" id="nt-a" name="adminPasscode" required autocomplete="off"><span class="help">Set when the backend was first set up. Ask whoever runs Rovers' finances.</span></div>
        <div class="btns"><button class="btn primary" type="submit">${icon('check')}Create trip</button><a class="btn" href="#/">Cancel</a></div>
      </div></form></div></main>`;
    $('#newtrip').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target, btn = $('button[type=submit]', f), fd = new FormData(f);
      const p = Object.fromEntries(fd.entries());
      p.members = String(p.members || '').split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
      p.copyAmounts = !!fd.get('copyAmounts');
      p.requireApproval = !!fd.get('requireApproval');
      btn.disabled = true; btn.textContent = 'Creating…';
      try {
        const r = await api('createTrip', p);
        LS.set('flash', `“${r.name}” is ready. Sign in with the treasurer passcode to finish setting it up.`);
        location.hash = '#/t/' + enc(r.id);
      } catch (e) {
        toast(e.message, true);
        btn.disabled = false; btn.innerHTML = icon('check') + 'Create trip';
      }
    };
  }

  /* ================================================================== LOGIN */
  async function viewLogin(id) {
    let trips = LS.get('trips', []);
    let t = trips.find((x) => x.id === id);
    const flash = LS.get('flash', ''); LS.del('flash');
    const draw = () => {
      app.innerHTML = `<main><div class="wrap formcard"><div class="pagehead"><div><h1>${esc(t ? t.name : 'Sign in')}</h1><p>Enter the OT or treasurer passcode for this trip.</p></div></div>
        ${flash ? `<div class="note green" style="margin-bottom:14px">${esc(flash)}</div>` : ''}
        <div class="card"><div class="body" id="loginbody">
          <form class="form" id="pform"><div class="field"><label for="pc">Passcode</label><input class="input" id="pc" type="password" required autocomplete="current-password" autofocus></div>
          ${DEMO ? '<p class="note small">Demo passcodes: <b>demo</b> (OT) or <b>treasurer</b> (treasurer).</p>' : ''}
          <div class="btns"><button class="btn primary" type="submit">Continue</button><a class="btn" href="#/">All trips</a></div></form>
        </div></div></div></main>`;
      $('#pform').onsubmit = async (ev) => {
        ev.preventDefault();
        const pass = $('#pc').value, btn = $('#pform button');
        btn.disabled = true; btn.textContent = 'Checking…';
        try {
          const r = await api('login', { tripId: id, passcode: pass });
          $('#loginbody').innerHTML = `<h2 style="font-size:20px;margin-bottom:4px">Who are you?</h2>
            <p class="muted small" style="margin:0 0 14px">Signing in as ${r.role === 'treasurer' ? '<b>treasurer</b>' : 'an <b>OT member</b>'}. Your name is recorded on everything you log.</p>
            <div class="names">${r.members.map((m) => `<button type="button" data-name="${esc(m.name)}"><span class="avatar${m.role === 'Treasurer' ? ' tr' : ''}">${esc(initials(m.name))}</span>${esc(m.name)}</button>`).join('')}</div>`;
          $$('#loginbody [data-name]').forEach((b) => {
            b.onclick = async () => {
              $$('#loginbody [data-name]').forEach((x) => { x.disabled = true; });
              try {
                const s = await api('login', { tripId: id, passcode: pass, name: b.dataset.name });
                setSession(id, s);
                $('#toast').innerHTML = '';
                st.tripId = null;
                route();
              } catch (e) { toast(e.message, true); $$('#loginbody [data-name]').forEach((x) => { x.disabled = false; }); }
            };
          });
        } catch (e) {
          toast(e.message, true);
          btn.disabled = false; btn.textContent = 'Continue';
        }
      };
    };
    draw();
    if (!t) {
      try { trips = (await api('listTrips', { all: true })).trips; LS.set('trips', trips); t = trips.find((x) => x.id === id); if (t) $('.pagehead h1').textContent = t.name; } catch { /* name is cosmetic */ }
    }
  }

  /* ================================================================== OVERVIEW */
  function viewOverview() {
    const d = st.data, c = calc(d), H = homeCur();
    const mine = c.people.find((p) => p.name === me());
    const denom = Math.max(c.income, c.expense, 1);
    const spentW = Math.min(100, ((c.expense - c.pendingExp) / denom) * 100);
    const pendW = Math.min(100 - spentW, (c.pendingExp / denom) * 100);
    const base = '#/t/' + enc(st.tripId);

    let personal = '';
    if (mine && !mine.isTr && mine.owed > 0.004) {
      personal = `<div class="note green" style="margin-bottom:16px"><b>${esc(treasurerName())} owes you ${money(mine.owed)}</b> for things you paid for.${mine.owed - mine.owedApproved > 0.004 ? (mine.owedApproved < 0.005 ? ' It’s still waiting for approval.' : ` ${money(mine.owed - mine.owedApproved)} of that is still waiting for approval.`) : ''} <a href="${base}/settle">Details</a></div>`;
    } else if (mine && !mine.isTr && mine.holding > 0.004) {
      personal = `<div class="note amber" style="margin-bottom:16px"><b>You're holding ${money(mine.holding)} of trip money.</b> Pass it to ${esc(treasurerName())}, then log it as a transfer. <a href="${base}/add?type=Transfer&from=${enc(me())}&to=${enc(treasurerName())}&amount=${mine.holding}">Log handover</a></div>`;
    }
    const pendingMine = isT() && c.pending.length
      ? `<div class="note amber" style="margin-bottom:16px"><b>${c.pending.length} entr${c.pending.length === 1 ? 'y needs' : 'ies need'} your approval.</b> <a href="${base}/ledger?status=Pending">Review now</a></div>` : '';

    const catMax = Math.max(1, ...c.cats.map((x) => Math.max(x.planned, x.spent)));
    const catRows = c.cats.filter((x) => x.planned || x.spent).map((x) => {
      const over = x.planned > 0 && x.spent > x.planned + 0.004;
      const w = x.planned > 0 ? Math.min(100, (x.spent / x.planned) * 100) : (x.spent / catMax) * 100;
      return `<div class="bl"><div class="top"><b>${esc(x.category)}</b><span class="${over ? 'over' : ''}">${money(x.spent)}${x.planned ? ' of ' + money(x.planned) : ' · not budgeted'}</span></div>
        <div class="bar${over ? ' over' : ''}"><i style="width:${w.toFixed(1)}%"></i></div></div>`;
    }).join('');

    const recent = d.entries.slice().sort((a, b) => (b.loggedAt || '').localeCompare(a.loggedAt || '')).slice(0, 6);

    app.innerHTML = `<section class="hero"><div class="wrap"><h1>${esc(d.trip.name)}</h1>
      <p class="sub">${d.settings.startDate || d.settings.endDate ? `<span>${esc(fmtRange(d.settings.startDate, d.settings.endDate))}</span>` : ''}
      <span class="chip${isT() ? ' tr' : ''}">${esc(me())} · ${isT() ? 'Treasurer' : 'OT'}</span>
      ${d.trip.status === 'Archived' ? '<span class="chip">Archived</span>' : ''}</p></div>${RIDGE}</section>
      <main class="with-hero"><div class="wrap">
      <div class="big"><div class="lab">Remaining budget</div>
        <div class="val num${c.remaining < 0 ? ' neg' : ''}">${money(c.remaining)}</div>
        <div class="meta"><span>Collected <b>${money(c.income)}</b></span><span>Spent <b>${money(c.expense)}</b></span>${c.pendingExp ? `<span>incl. <b>${money(c.pendingExp)}</b> awaiting approval</span>` : ''}</div>
        <div class="stack" role="img" aria-label="${money(c.expense)} spent of ${money(c.income)} collected"><i class="spent" style="width:${spentW.toFixed(1)}%"></i><i class="pend" style="width:${pendW.toFixed(1)}%"></i></div>
        <div class="legend"><span><i style="background:var(--blue)"></i>Spent</span>${c.pendingExp ? '<span><i style="background:var(--amber)"></i>Awaiting approval</span>' : ''}<span><i style="background:var(--sky2);border:1px solid var(--line)"></i>Left to spend</span></div>
      </div>
      ${pendingMine}${personal}
      <div class="stats">
        <a class="stat" href="${base}/settle"><div class="lab">Held by ${esc(treasurerName())}</div><div class="val num">${money(c.cashHeld)}</div><div class="hint">Trip money with the treasurer</div></a>
        <a class="stat" href="${base}/settle"><div class="lab">Owed to OT</div><div class="val num">${money(c.owedTotal)}</div><div class="hint">${c.owedPeople.length ? c.owedPeople.length + ' to reimburse' : 'Everyone is settled'}</div></a>
        <a class="stat${c.pending.length ? ' warn' : ''}" href="${base}/ledger?status=Pending"><div class="lab">Awaiting approval</div><div class="val num">${c.pending.length}</div><div class="hint">${c.pending.length ? money(sum(c.pending, (e) => e.home)) + ' in total' : 'Nothing waiting'}</div></a>
      </div>
      <div class="two">
        <div>
          <section class="card"><header><h2>Spending by category</h2>${isT() ? `<a href="${base}/setup#budget">Edit budget</a>` : ''}</header>
            <div class="body">${catRows || '<p class="muted" style="margin:0">No spending yet. Planned amounts appear here once the treasurer adds a budget.</p>'}</div></section>
          <section class="card"><header><h2>Recent activity</h2><a href="${base}/ledger">See all</a></header>
            ${recent.length ? `<ul class="list">${recent.map((e) => `<li>${entryRow(e)}</li>`).join('')}</ul>` : `<div class="empty"><b>Nothing logged yet</b>Tap “Add” to log the first payment.</div>`}</section>
        </div>
        <div>
          <section class="card"><header><h2>Projection</h2></header><div class="body">
            <div class="proj"><span>Expected participant fees</span><span class="num">${money(c.expectedFees)}</span>
              <span>Planned spending</span><span class="num">${money(c.planned)}</span>
              <span class="total">Projected ${c.expectedFees - c.planned < 0 ? 'shortfall' : 'surplus'}</span><span class="num total" style="color:${c.expectedFees - c.planned < 0 ? 'var(--red)' : 'var(--green)'}">${money(c.expectedFees - c.planned)}</span></div>
            ${!c.expectedFees && !c.planned ? `<p class="muted small" style="margin:12px 0 0">Add participants' fees and planned budget lines in ${isT() ? `<a href="${base}/setup">Setup</a>` : 'Setup (treasurer)'} to see this.</p>` : ''}
          </div></section>
          <section class="card"><header><h2>Trip fees</h2><a href="${base}/fees">Details</a></header><div class="body">
            ${c.fees.length ? `<div class="top" style="display:flex;justify-content:space-between;gap:10px"><b>${c.feesDone} of ${c.fees.length} paid in full</b><span class="muted small">${money(c.feesPaid)} of ${money(c.expectedFees)}</span></div>
              <div class="bar green"><i style="width:${c.expectedFees ? Math.min(100, (c.feesPaid / c.expectedFees) * 100).toFixed(1) : 0}%"></i></div>`
              : '<p class="muted" style="margin:0">No participants added yet.</p>'}
          </div></section>
        </div>
      </div>
      <p class="foot">${st.lastFetch ? 'Updated ' + ago(st.lastFetch) : 'Showing saved copy, refreshing…'} · Amounts in ${esc(H)}</p>
      </div></main>`;
  }

  function entryLabel(e) {
    if (e.type !== 'Transfer') return e.description;
    if (e.description && e.description !== 'Reimbursement') return e.description;
    const tn = treasurerName();
    if (e.person === tn) return 'Reimbursement to ' + e.to;
    if (e.to === tn) return 'Handover from ' + e.person;
    return 'Transfer to ' + e.to;
  }
  function entrySub(e) {
    const bits = [];
    if (e.type === 'Expense') bits.push(e.category, 'paid by ' + e.person);
    else if (e.type === 'Income') bits.push(e.participant ? 'from ' + e.participant : e.category, 'received by ' + e.person);
    else bits.push(e.person + ' → ' + e.to);
    return bits.filter(Boolean).join(' · ');
  }
  function entryRow(e) {
    const H = homeCur();
    const foreign = e.currency && e.currency !== H;
    const sign = e.type === 'Income' ? '+' : e.type === 'Expense' ? '−' : '';
    return `<button class="entry" data-act="open" data-id="${esc(e.id)}">
      <span class="ico ${esc(e.type)}">${icon(e.type === 'Income' ? 'in' : e.type === 'Expense' ? 'out' : 'swap')}</span>
      <span class="t">${esc(entryLabel(e))}</span>
      <span class="amt num${e.type === 'Income' ? ' in' : ''}">${sign}${money(Math.abs(e.home))}</span>
      <span class="s">${esc(entrySub(e))}</span>
      <span class="r">${foreign ? esc(money(e.amount, e.currency)) : ''}${e.receipt ? icon('clip') : ''}${e.status !== 'Approved' ? `<span class="pill ${esc(e.status)}">${esc(e.status)}</span>` : ''}</span>
    </button>`;
  }

  /* ================================================================== LEDGER */
  function viewLedger(arg, q) {
    const d = st.data;
    if (!st.filters || !st.rendered) {
      st.filters = { type: q.get('type') || 'all', status: q.get('status') || '', q: '', person: q.get('person') || '', cat: '' };
    }
    const f = st.filters;
    const all = d.entries;
    const pendingN = all.filter((e) => e.status === 'Pending').length;
    const cats = Array.from(new Set(all.filter((e) => e.type === 'Expense').map((e) => e.category))).sort();
    const persons = Array.from(new Set(all.flatMap((e) => [e.person, e.to]).filter(Boolean))).sort();
    const shown = all.filter((e) => (f.type === 'all' || e.type === f.type)
      && (!f.status || e.status === f.status)
      && (!f.person || e.person === f.person || e.to === f.person)
      && (!f.cat || e.category === f.cat)
      && (!f.q || [e.description, e.category, e.person, e.to, e.participant, e.notes].join(' ').toLowerCase().includes(f.q.toLowerCase())))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.loggedAt || '').localeCompare(a.loggedAt || ''));
    const live = shown.filter((e) => e.status !== 'Rejected');
    let lastDay = '';
    const items = shown.map((e) => {
      const head = e.date !== lastDay ? `<li><div class="daylab">${esc(fmtDate(e.date, { year: 'numeric' }))}</div></li>` : '';
      lastDay = e.date;
      return head + `<li>${entryRow(e)}</li>`;
    }).join('');
    const chip = (k, v, l, n) => `<button class="fchip" data-f="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${l}${n != null ? `<span class="c">${n}</span>` : ''}</button>`;

    app.innerHTML = `<main><div class="wrap"><div class="pagehead"><div><h1>Ledger</h1><p>Every payment in and out, newest first.</p></div>
      <div class="btns">${isT() && f.status === 'Pending' && pendingN ? `<button class="btn good sm" data-act="approve-all">${icon('check')}Approve all ${pendingN}</button>` : ''}
      <button class="btn sm" data-act="export">${icon('dl')}CSV</button></div></div>
      <div class="toolbar">
        <input class="search" type="search" id="lq" placeholder="Search description, person, notes…" value="${esc(f.q)}" aria-label="Search entries">
        ${chip('type', 'all', 'All')}${chip('type', 'Expense', 'Expenses')}${chip('type', 'Income', 'Income')}${chip('type', 'Transfer', 'Transfers')}
        ${chip('status', 'Pending', 'Pending', pendingN)}
        <select class="fsel" id="lp" aria-label="Filter by person"><option value="">Everyone</option>${persons.map((p) => `<option ${f.person === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
        ${cats.length ? `<select class="fsel" id="lc" aria-label="Filter by category"><option value="">All categories</option>${cats.map((x) => `<option ${f.cat === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="totals"><span><b>${shown.length}</b> entr${shown.length === 1 ? 'y' : 'ies'}</span>
        <span>Out <b>${money(sum(live.filter((e) => e.type === 'Expense'), (e) => e.home))}</b></span>
        <span>In <b>${money(sum(live.filter((e) => e.type === 'Income'), (e) => e.home))}</b></span>
        ${live.some((e) => e.type === 'Transfer') ? `<span>Transfers <b>${money(sum(live.filter((e) => e.type === 'Transfer'), (e) => e.home))}</b></span>` : ''}</div>
      <section class="card">${shown.length ? `<ul class="list">${items}</ul>` : `<div class="empty"><b>${all.length ? 'No matches' : 'Nothing logged yet'}</b>${all.length ? 'Try a different filter.' : 'Tap “Add” to log the first payment.'}</div>`}</section>
      </div></main>`;

    $$('[data-f]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.f, v = b.dataset.v;
        f[k] = k === 'status' && f.status === v ? '' : v;
        if (k === 'status' && location.hash.includes('?')) {
          history.replaceState(null, '', '#/t/' + enc(st.tripId) + '/ledger');
          st.routeKey = location.hash; st.view.q = new URLSearchParams();
        }
        viewLedger(null, new URLSearchParams());
      };
    });
    const qi = $('#lq');
    qi.oninput = () => {
      f.q = qi.value;
      clearTimeout(viewLedger.t);
      viewLedger.t = setTimeout(() => { const pos = qi.selectionStart; viewLedger(null, new URLSearchParams()); const n = $('#lq'); n.focus(); n.setSelectionRange(pos, pos); }, 200);
    };
    $('#lp').onchange = (e) => { f.person = e.target.value; viewLedger(null, new URLSearchParams()); };
    if ($('#lc')) $('#lc').onchange = (e) => { f.cat = e.target.value; viewLedger(null, new URLSearchParams()); };
  }

  /* ------------------------------------------------------------------ entry sheet */
  const sheet = $('#sheet');
  function openSheet(html) {
    sheet.innerHTML = html;
    if (!sheet.open) sheet.showModal();
  }
  function closeSheet() { if (sheet.open) sheet.close(); }
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

  const canEdit = (e) => isT() || (e.loggedBy === me() && e.status !== 'Approved');

  function openEntry(id) {
    const e = st.data.entries.find((x) => x.id === id);
    if (!e) return;
    const H = homeCur();
    const rows = [
      ['Date', fmtDate(e.date, { year: 'numeric' })],
      ['Type', e.type === 'Transfer' ? 'Transfer / reimbursement' : e.type],
      e.type !== 'Transfer' ? ['Category', e.category] : null,
      ['Amount', money(e.amount, e.currency) + (e.currency !== H ? ' (' + money(e.home) + ')' : '')],
      e.type === 'Expense' ? ['Paid by', e.person] : e.type === 'Income' ? ['Received by', e.person] : ['From → to', e.person + ' → ' + e.to],
      e.participant ? ['Participant', e.participant] : null,
      ['Status', `<span class="pill ${esc(e.status)}">${esc(e.status)}</span>`],
      e.notes ? ['Notes', esc(e.notes)] : null,
      ['Logged by', esc(e.loggedBy) + (e.loggedAt ? ' · ' + esc(new Date(e.loggedAt).toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short' })) : '')],
    ].filter(Boolean);
    const base = '#/t/' + enc(st.tripId);
    openSheet(`<header><div><h2>${esc(entryLabel(e))}</h2><p class="muted small" style="margin:4px 0 0">${esc(entrySub(e))}</p></div>
      <button class="iconbtn" data-act="close" aria-label="Close">${icon('x')}</button></header>
      <div class="body"><dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${['Status', 'Notes', 'Logged by'].includes(k) ? v : esc(v)}</dd>`).join('')}</dl>
      ${e.receipt ? (e.receipt.startsWith('data:image/')
        ? `<p style="margin:16px 0 0"><img src="${esc(e.receipt)}" alt="Receipt" style="max-width:100%;max-height:320px;border-radius:10px;border:1px solid var(--line)"></p>`
        : `<p style="margin:16px 0 0"><a class="btn sm" href="${esc(e.receipt)}" target="_blank" rel="noopener">${icon('clip')}View receipt</a></p>`) : ''}
      <div class="btns">
        ${isT() && e.status !== 'Approved' ? `<button class="btn good" data-act="status" data-id="${esc(e.id)}" data-s="Approved">${icon('check')}Approve</button>` : ''}
        ${isT() && e.status !== 'Rejected' ? `<button class="btn danger" data-act="status" data-id="${esc(e.id)}" data-s="Rejected">Reject</button>` : ''}
        ${isT() && e.status === 'Rejected' ? `<button class="btn" data-act="status" data-id="${esc(e.id)}" data-s="Pending">Move back to pending</button>` : ''}
        ${canEdit(e) ? `<a class="btn" href="${base}/edit/${enc(e.id)}">Edit</a><button class="btn danger" data-act="delete" data-id="${esc(e.id)}">Delete</button>` : ''}
      </div>
      ${!canEdit(e) ? `<p class="muted small" style="margin:14px 0 0">${e.status === 'Approved' ? 'Approved entries can only be changed by the treasurer.' : 'Only the person who logged this, or the treasurer, can change it.'}</p>` : ''}
      </div>`);
  }

  async function setStatus(ids, status) {
    try {
      await api('setStatus', { token: session(st.tripId).token, ids, status });
      ids.forEach((id) => { const e = st.data.entries.find((x) => x.id === id); if (e) e.status = status; });
      closeSheet(); renderView();
      toast(ids.length > 1 ? `${ids.length} entries ${status.toLowerCase()}` : `Marked ${status.toLowerCase()}`);
      refresh(true);
    } catch (e) { handleErr(e); }
  }
  async function deleteEntry(id) {
    if (!confirm('Delete this entry? This can\'t be undone (it stays in the audit log).')) return;
    try {
      await api('deleteEntry', { token: session(st.tripId).token, id });
      st.data.entries = st.data.entries.filter((x) => x.id !== id);
      closeSheet(); renderView(); toast('Entry deleted');
      refresh(true);
    } catch (e) { handleErr(e); }
  }
  function handleErr(e) {
    if (e.code === 'AUTH') signOut(st.tripId, e.message);
    else toast(e.message, true);
  }

  /* ================================================================== ADD / EDIT */
  function viewEntryForm(editId, q) {
    const d = st.data, H = homeCur(), fx = foreignCurrencies();
    const editing = editId ? d.entries.find((e) => e.id === editId) : null;
    const base = '#/t/' + enc(st.tripId);
    if (editId && !editing) { app.innerHTML = errorBox('That entry no longer exists.'); return; }
    if (editing && !canEdit(editing)) { app.innerHTML = errorBox('You can’t edit this entry.'); return; }
    q = q || new URLSearchParams();
    // While the trip is on, default to the trip's currency (e.g. KRW).
    const onTrip = fx.length && d.settings.startDate && d.settings.startDate <= today() && (!d.settings.endDate || today() <= d.settings.endDate);
    const e = editing || {
      type: q.get('type') || 'Expense', date: today(), amount: q.get('amount') || '',
      currency: onTrip && !q.get('amount') ? fx[0].code : H, home: '',
      person: q.get('from') || q.get('person') || '', to: q.get('to') || '', participant: q.get('participant') || '',
      category: '', description: '', notes: '', receipt: '',
    };
    const members = d.members.map((m) => m.name);
    const memberOpts = (sel) => members.map((n) => `<option ${n === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
    const cats = d.budget.map((b) => b.category);
    if (e.category && e.type === 'Expense' && !cats.includes(e.category)) cats.push(e.category);
    const curs = [H].concat(fx.map((c) => c.code));
    if (e.currency && !curs.includes(e.currency)) curs.push(e.currency);
    const needsApproval = !isT() && d.settings.requireApproval !== 'No';
    const back = q.get('back') === 'settle' ? base + '/settle' : q.get('back') === 'fees' ? base + '/fees' : base + '/ledger';

    app.innerHTML = `<main><div class="wrap formcard"><div class="pagehead"><div><h1>${editing ? 'Edit entry' : 'Add entry'}</h1>
      <p>${editing ? 'Changes are recorded in the audit log.' : 'Log money in or out for this trip.'}</p></div></div>
      <form class="card" id="ef" novalidate><div class="body form">
        <div class="seg" role="group" aria-label="Entry type">
          ${['Expense', 'Income', 'Transfer'].map((t) => `<button type="button" data-type="${t}" aria-pressed="${e.type === t}">${t === 'Transfer' ? 'Reimburse' : t}</button>`).join('')}
        </div>
        <p class="help small muted" id="typehelp" style="margin:-6px 0 0"></p>
        <div class="field"><label for="f-amt">Amount</label>
          <div class="amount"><input class="input" id="f-amt" name="amount" inputmode="decimal" placeholder="0.00" value="${esc(e.amount)}" required>
          <select class="input" id="f-cur" name="currency" aria-label="Currency">${curs.map((c) => `<option ${c === e.currency ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
          <div class="conv" id="conv" hidden>
            <div class="field"><label for="f-home">Amount in ${esc(H)}</label><input class="input" id="f-home" name="home" inputmode="decimal" value="${esc(editing && editing.currency !== H ? editing.home : '')}">
            <span class="help" id="convhelp"></span></div>
          </div>
        </div>
        <div class="row2">
          <div class="field"><label for="f-date">Date</label><input class="input" type="date" id="f-date" name="date" value="${esc(e.date)}" required></div>
          <div class="field" data-for="Expense"><label for="f-cat">Category</label><select class="input" id="f-cat" name="category">
            <option value="">${cats.length ? 'Choose a category' : '(add categories in Setup)'}</option>${cats.map((c) => `<option ${c === e.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
          <div class="field" data-for="Income"><label for="f-part">From participant</label><select class="input" id="f-part" name="participant">
            <option value="">Not a participant fee</option>${d.participants.map((p) => `<option ${p.name === e.participant ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label for="f-desc" id="desclab">Description</label><input class="input" id="f-desc" name="description" maxlength="200" value="${esc(editing ? e.description : '')}"></div>
        <div class="row2">
          <div class="field"><label for="f-person" id="personlab">Paid by</label><select class="input" id="f-person" name="person">${memberOpts(e.person || (e.type === 'Expense' ? me() : treasurerName()))}</select>
            <span class="help" id="personhelp"></span></div>
          <div class="field" data-for="Transfer"><label for="f-to">To</label><select class="input" id="f-to" name="to">${memberOpts(e.to || '')}</select></div>
        </div>
        <div class="field"><span class="lab">Receipt <span class="muted" style="font-weight:400">(photo or PDF)</span></span>
          <div class="file"><input type="file" id="f-rec" accept="image/*,application/pdf" class="input" style="min-height:auto">
          <span id="recprev">${e.receipt ? `${e.receipt.startsWith('data:') ? 'Receipt attached' : `<a href="${esc(e.receipt)}" target="_blank" rel="noopener">Current receipt</a>`} · <label class="radio"><input type="checkbox" id="f-recdel"> Remove</label>` : ''}</span></div>
          <span class="help">Photos are shrunk before uploading so they send quickly on mobile data.</span></div>
        <div class="field"><label for="f-notes">Notes <span class="muted" style="font-weight:400">(optional)</span></label><textarea class="input" id="f-notes" name="notes" maxlength="500" placeholder="e.g. split with Sokcho group, card statement amount">${esc(e.notes)}</textarea></div>
        ${needsApproval ? `<p class="note small" style="margin:0">${esc(treasurerName())} will need to approve this. Until then it shows as “Pending”.</p>` : ''}
        <div class="btns"><button class="btn primary" type="submit" id="savebtn">${icon('check')}Save</button><a class="btn" href="${back}">Cancel</a></div>
      </div></form></div></main>`;

    const form = $('#ef');
    let type = e.type;
    let homeDirty = !!(editing && editing.currency !== H);
    const sync = () => {
      $$('.seg button', form).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === type)));
      $$('[data-for]', form).forEach((el) => { el.hidden = el.dataset.for !== type; });
      const texts = {
        Expense: ['Something bought for the trip. Pick who actually paid. If it came out of trip funds, that’s the treasurer.', 'Paid by', 'What was it for?'],
        Income: ['Money coming in, usually a participant’s trip fee. Pick who received it.', 'Received by', 'Description'],
        Transfer: ['Money moving between OT members, e.g. the treasurer paying someone back, or handing collected fees to the treasurer.', 'From', 'Description (optional)'],
      }[type];
      $('#typehelp').textContent = texts[0];
      $('#personlab').textContent = texts[1];
      $('#desclab').textContent = texts[2];
      $('#f-desc').placeholder = type === 'Expense' ? 'e.g. Taxi to Sokcho bus terminal' : type === 'Income' ? 'e.g. Trip fee' : 'Reimbursement';
      $('#personhelp').textContent = type === 'Expense' && $('#f-person').value === treasurerName() ? 'Paid from trip funds.' : '';
      $('#savebtn').lastChild.textContent = 'Save ' + (type === 'Transfer' ? 'transfer' : type.toLowerCase());
      updConv();
    };
    const updConv = () => {
      const cur = $('#f-cur').value;
      const foreign = cur !== H;
      $('#conv').hidden = !foreign;
      if (!foreign) return;
      const rate = (fx.find((c) => c.code === cur) || {}).rate;
      const amt = parseFloat(String($('#f-amt').value).replace(/,/g, ''));
      if (rate && isFinite(amt)) {
        const calcd = r2(amt / rate).toFixed(2);
        if (!homeDirty) $('#f-home').value = calcd;
        $('#convhelp').textContent = `At 1 ${H} = ${rate} ${cur}, that’s about ${money(calcd)}. If your card statement shows a different ${H} amount, type that instead.`;
      } else {
        $('#convhelp').textContent = rate ? '' : `No ${cur} rate is set for this trip. Type the ${H} amount you were charged.`;
      }
    };
    $$('.seg button', form).forEach((b) => {
      b.onclick = () => {
        type = b.dataset.type;
        const p = $('#f-person');
        if (!editing) {
          if (type === 'Expense') p.value = me();
          if (type === 'Income') p.value = treasurerName();
          if (type === 'Transfer') { p.value = q.get('from') || treasurerName(); const to = $('#f-to'); if (to.value === p.value) to.value = members.find((n) => n !== p.value) || ''; }
        }
        sync();
      };
    });
    $('#f-person').onchange = sync;
    $('#f-cur').onchange = () => { homeDirty = false; updConv(); };
    $('#f-amt').oninput = updConv;
    $('#f-home').oninput = () => { homeDirty = true; };
    if (type === 'Transfer' && !e.to) { const to = $('#f-to'); to.value = members.find((n) => n !== $('#f-person').value) || ''; }
    if (type === 'Transfer' && e.to) $('#f-to').value = e.to;
    $('#f-rec').onchange = (ev) => {
      const file = ev.target.files[0];
      const pv = $('#recprev');
      if (!file) return;
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        pv.innerHTML = `<img src="${url}" alt="Receipt preview">`;
      } else pv.textContent = file.name;
    };
    sync();

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = $('#savebtn');
      const amount = parseFloat(String($('#f-amt').value).replace(/,/g, ''));
      const cur = $('#f-cur').value;
      if (!isFinite(amount) || !amount) { toast('Enter an amount.', true); $('#f-amt').focus(); return; }
      let home = cur === H ? amount : parseFloat(String($('#f-home').value).replace(/,/g, ''));
      if (!isFinite(home) || !home) { toast(`Enter the amount in ${H}.`, true); $('#f-home').focus(); return; }
      if (type === 'Expense' && !$('#f-cat').value) { toast('Pick a category.', true); $('#f-cat').focus(); return; }
      if (type === 'Expense' && !$('#f-desc').value.trim()) { toast('Add a short description.', true); $('#f-desc').focus(); return; }
      if (type === 'Transfer' && $('#f-to').value === $('#f-person').value) { toast('A transfer needs two different people.', true); return; }
      const entry = {
        id: editing ? editing.id : undefined, type, date: $('#f-date').value, amount: r2(amount), currency: cur, home: r2(home),
        description: $('#f-desc').value.trim(), category: type === 'Expense' ? $('#f-cat').value : '',
        person: $('#f-person').value, to: type === 'Transfer' ? $('#f-to').value : '',
        participant: type === 'Income' ? $('#f-part').value : '', notes: $('#f-notes').value.trim(),
      };
      if (type === 'Income' && !entry.description) entry.description = entry.participant ? 'Trip fee' : '';
      if (type === 'Income' && !entry.description) { toast('Add a short description.', true); $('#f-desc').focus(); return; }
      btn.disabled = true; btn.lastChild.textContent = 'Saving…';
      try {
        const file = $('#f-rec').files[0];
        let receipt = null;
        if (file) { btn.lastChild.textContent = 'Uploading receipt…'; receipt = await prepReceipt(file); }
        const r = await api('saveEntry', { token: session(st.tripId).token, entry, receipt, removeReceipt: !!($('#f-recdel') && $('#f-recdel').checked) });
        const i = st.data.entries.findIndex((x) => x.id === r.entry.id);
        if (i >= 0) st.data.entries[i] = r.entry; else st.data.entries.push(r.entry);
        LS.set('cache.' + st.tripId, st.data);
        toast(r.entry.status === 'Pending' ? 'Saved. Waiting for the treasurer’s approval.' : 'Saved');
        st.lastFetch = 0;
        location.hash = back.slice(back.indexOf('#'));
      } catch (err) {
        handleErr(err);
        btn.disabled = false; sync();
      }
    };
  }

  async function prepReceipt(file) {
    const toB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
    if (file.type === 'application/pdf') {
      if (file.size > 8e6) throw new Error('That PDF is too large (max 8 MB).');
      return { name: file.name, mimeType: 'application/pdf', data: await toB64(file) };
    }
    if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) throw new Error('Receipts must be a photo or a PDF.');
    try {
      const bmp = 'createImageBitmap' in window ? await createImageBitmap(file) : await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
      const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8));
      return { name: file.name.replace(/\.\w+$/, '') + '.jpg', mimeType: 'image/jpeg', data: await toB64(blob) };
    } catch {
      if (file.size > 8e6) throw new Error('That photo is too large (max 8 MB).');
      const mime = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'].includes(file.type) ? file.type : 'image/heic';
      return { name: file.name, mimeType: mime, data: await toB64(file) };
    }
  }

  /* ================================================================== SETTLE UP */
  function viewSettle() {
    const c = calc(st.data), base = '#/t/' + enc(st.tripId), tn = treasurerName();
    const owing = c.owedPeople.slice().sort((a, b) => b.owed - a.owed);
    const holding = c.holdingPeople.slice().sort((a, b) => b.holding - a.holding);
    const settled = c.people.filter((p) => !p.isTr && p.owed <= 0.004 && p.holding <= 0.004);
    const breakdown = (p) => p.entries.length ? `<details><summary>${p.entries.length} entr${p.entries.length === 1 ? 'y' : 'ies'}</summary><ul class="mini">${p.entries
      .slice().sort((a, b) => b.date.localeCompare(a.date)).map((e) => {
        const plus = (e.type === 'Expense' && e.person === p.name) || (e.type === 'Transfer' && e.person === p.name);
        return `<li><span>${esc(fmtDate(e.date))} · ${esc(entryLabel(e))}${e.status === 'Pending' ? ' <span class="pill Pending">Pending</span>' : ''}</span><span>${plus ? '' : '−'}${money(e.home)}</span></li>`;
      }).join('')}</ul></details>` : '';
    const prow = (p, valHtml, sub, act) => `<li><div class="prow"><span class="avatar${p.isTr ? ' tr' : ''}">${esc(initials(p.name))}</span>
      <span class="n">${esc(p.name)}${p.name === me() ? ' <span class="muted small">(you)</span>' : ''}</span>${valHtml}
      <span class="d">${sub}</span>${act ? `<span class="act">${act}</span>` : ''}${breakdown(p)}</div></li>`;

    app.innerHTML = `<main><div class="wrap"><div class="pagehead"><div><h1>Settle up</h1><p>Who has trip money, and who needs paying back.</p></div></div>
      <section class="card"><header><h2>Treasurer</h2></header><ul class="list">
        ${c.tr ? prow(c.tr, `<span class="v num">${money(c.tr.net)}</span>`, `Holding trip money · collected ${money(c.tr.collected)}, paid ${money(c.tr.paid)}`) : '<li><div class="empty">No treasurer set. Add one in Setup.</div></li>'}
      </ul></section>
      <section class="card"><header><h2>${esc(tn)} owes</h2><span class="muted small">${money(c.owedTotal)} in total</span></header>
        ${owing.length ? `<ul class="list">${owing.map((p) => prow(p, `<span class="v num owed">${money(p.owed)}</span>`,
          `Paid ${money(p.paid)}${p.reimbursed ? ` · reimbursed ${money(p.reimbursed)}` : ''}${p.collected ? ` · collected ${money(p.collected)}` : ''}${p.owed - p.owedApproved > 0.004 ? ` · <b>${money(p.owed - p.owedApproved)} awaiting approval</b>` : ''}`,
          isT() ? `<a class="btn sm" href="${base}/add?type=Transfer&from=${enc(tn)}&to=${enc(p.name)}&amount=${p.owedApproved || p.owed}&back=settle">Record payment</a>` : '')).join('')}</ul>`
          : '<div class="empty"><b>Nobody needs paying back</b>When an OT member pays for something themselves, it shows up here.</div>'}
      </section>
      ${holding.length ? `<section class="card"><header><h2>Holding trip money</h2></header><ul class="list">${holding.map((p) => prow(p, `<span class="v num hold">${money(p.holding)}</span>`,
        `Collected ${money(p.collected)}${p.paid ? ` · paid ${money(p.paid)}` : ''}${p.handedOver ? ` · handed over ${money(p.handedOver)}` : ''}. Should pass this to ${esc(tn)}.`,
        isT() || p.name === me() ? `<a class="btn sm" href="${base}/add?type=Transfer&from=${enc(p.name)}&to=${enc(tn)}&amount=${p.holding}&back=settle">Record handover</a>` : '')).join('')}</ul></section>` : ''}
      ${settled.length ? `<section class="card"><header><h2>Settled</h2></header><ul class="list">${settled.map((p) => prow(p, '<span class="v ok">Settled</span>',
        p.paid || p.collected ? `Paid ${money(p.paid)} · reimbursed ${money(p.reimbursed)}` : 'Nothing logged yet')).join('')}</ul></section>` : ''}
      <p class="foot">Owed = what they paid for the trip, minus money they collected or were already paid back. Rejected entries don’t count.</p>
      </div></main>`;
  }

  /* ================================================================== FEES */
  function viewFees() {
    const c = calc(st.data), base = '#/t/' + enc(st.tripId), tn = treasurerName();
    const order = { unpaid: 0, part: 1, paid: 2 };
    const fees = c.fees.slice().sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
    const other = st.data.entries.filter((e) => e.type === 'Income' && e.status !== 'Rejected' && !e.participant);
    app.innerHTML = `<main><div class="wrap"><div class="pagehead"><div><h1>Trip fees</h1><p>${c.feesDone} of ${c.fees.length} participants have paid in full · ${money(c.feesPaid)} of ${money(c.expectedFees)}</p></div>
      ${isT() ? `<a class="btn sm" href="${base}/setup#participants">Edit participants</a>` : ''}</div>
      <section class="card">${fees.length ? `<ul class="list">${fees.map((f) => `<li><div class="prow"><span class="avatar">${esc(initials(f.name))}</span>
        <span class="n">${esc(f.name)}</span><span class="v num" style="font-size:17px">${money(f.paid)}<span class="muted small" style="font-weight:500"> / ${money(f.fee)}</span></span>
        <span class="d"><span class="pill ${f.status}">${f.status === 'paid' ? 'Paid' : f.status === 'part' ? money(f.left) + ' left' : 'Not paid'}</span></span>
        ${f.status !== 'paid' ? `<span class="act"><a class="btn sm" href="${base}/add?type=Income&participant=${enc(f.name)}&person=${enc(isT() ? tn : me())}&amount=${f.left || ''}&back=fees">Record payment</a></span>` : ''}
        </div></li>`).join('')}</ul>` : `<div class="empty"><b>No participants yet</b>${isT() ? `<a href="${base}/setup#participants">Add participants and their fees</a>` : 'The treasurer can add them in Setup.'}</div>`}</section>
      ${other.length ? `<section class="card"><header><h2>Other income</h2><span class="muted small">${money(sum(other, (e) => e.home))}</span></header><ul class="list">${other.map((e) => `<li>${entryRow(e)}</li>`).join('')}</ul></section>` : ''}
      </div></main>`;
  }

  /* ================================================================== SETUP */
  function viewSetup() {
    const d = st.data, base = '#/t/' + enc(st.tripId);
    if (!isT()) {
      app.innerHTML = `<main><div class="wrap formcard"><div class="pagehead"><div><h1>Trip</h1><p>Only the treasurer can change trip settings.</p></div></div>
        <section class="card"><div class="body"><dl class="kv">
          <dt>Trip</dt><dd>${esc(d.trip.name)}</dd>
          ${d.settings.startDate ? `<dt>Dates</dt><dd>${esc(fmtRange(d.settings.startDate, d.settings.endDate))}</dd>` : ''}
          <dt>Treasurer</dt><dd>${esc(treasurerName())}</dd>
          <dt>OT</dt><dd>${esc(d.members.filter((m) => m.role !== 'Treasurer').map((m) => m.name).join(', ') || '-')}</dd>
          <dt>Currencies</dt><dd>${esc(homeCur())}${foreignCurrencies().map((c) => ` · ${esc(c.code)} (1 ${esc(homeCur())} = ${c.rate || '?'})`).join('')}</dd>
          <dt>Approval</dt><dd>${d.settings.requireApproval === 'No' ? 'Not required' : 'Treasurer approves OT entries'}</dd>
        </dl><div class="btns" style="margin-top:18px"><button class="btn" data-act="export">${icon('dl')}Download ledger (CSV)</button><button class="btn danger" data-act="logout">${icon('logout')}Sign out</button></div></div></section></div></main>`;
      return;
    }
    const s = d.settings, fx = foreignCurrencies();
    const x = `<button type="button" class="x" data-del aria-label="Remove">${icon('x')}</button>`;
    const memberRow = (m) => `<div class="erow m"><input class="input" name="name" value="${esc(m.name)}" placeholder="Name" aria-label="Name">
      <label class="radio"><input type="radio" name="tr" ${m.role === 'Treasurer' ? 'checked' : ''}> Treasurer</label>${x}</div>`;
    const partRow = (p) => `<div class="erow"><input class="input" name="name" value="${esc(p.name)}" placeholder="Name" aria-label="Participant name">
      <input class="input" name="fee" inputmode="decimal" value="${p.fee || p.fee === 0 ? esc(p.fee) : ''}" placeholder="Fee" aria-label="Fee due">${x}</div>`;
    const budRow = (b) => `<div class="erow"><input class="input" name="category" value="${esc(b.category)}" placeholder="Category" aria-label="Category">
      <input class="input" name="planned" inputmode="decimal" value="${b.planned || b.planned === 0 ? esc(b.planned) : ''}" placeholder="Planned" aria-label="Planned amount">${x}</div>`;
    const fxRow = (c) => `<div class="erow"><input class="input" name="code" value="${esc(c.code)}" maxlength="3" placeholder="e.g. KRW" aria-label="Currency code">
      <input class="input" name="rate" inputmode="decimal" value="${c.rate ? esc(c.rate) : ''}" placeholder="Rate" aria-label="Rate">${x}</div>`;

    app.innerHTML = `<main><div class="wrap formcard"><div class="pagehead"><div><h1>Setup</h1><p>Treasurer-only settings for this trip. Each section saves on its own.</p></div></div>

      <form class="card" id="s-trip"><header><h2>Trip details</h2></header><div class="body form">
        <div class="field"><label for="st-n">Trip name</label><input class="input" id="st-n" name="name" value="${esc(s.name || d.trip.name)}" maxlength="80"></div>
        <div class="row2"><div class="field"><label for="st-s">Start date</label><input class="input" type="date" id="st-s" name="startDate" value="${esc(s.startDate)}"></div>
          <div class="field"><label for="st-e">End date</label><input class="input" type="date" id="st-e" name="endDate" value="${esc(s.endDate)}"></div></div>
        <div class="field"><label for="st-h">Home currency</label><input class="input" id="st-h" name="homeCurrency" value="${esc(homeCur())}" maxlength="3" style="max-width:140px"><span class="help">All totals are shown in this currency.</span></div>
        <div class="field"><span class="lab">Trip currencies</span><span class="help">Rate = how many of that currency you get for 1 ${esc(homeCur())}. Update it if the rate moves a lot.</span>
          <div class="editor" id="fx">${(fx.length ? fx : [{ code: '', rate: '' }]).map(fxRow).join('')}</div>
          <button type="button" class="btn sm" data-add="fx" style="justify-self:start">${icon('plus')}Add currency</button></div>
        <label class="check"><input type="checkbox" name="requireApproval" ${s.requireApproval !== 'No' ? 'checked' : ''}> Expenses and income logged by OT need my approval</label>
        <div class="btns"><button class="btn primary" type="submit">Save trip details</button></div></div></form>

      <form class="card" id="s-members"><header><h2>OT members</h2></header><div class="body form">
        <div class="editor" id="mem">${d.members.map(memberRow).join('')}</div>
        <button type="button" class="btn sm" data-add="mem" style="justify-self:start">${icon('plus')}Add OT member</button>
        <p class="help small muted" style="margin:0">Renaming someone doesn’t change entries already logged under their old name.</p>
        <div class="btns"><button class="btn primary" type="submit">Save OT members</button></div></div></form>

      <form class="card" id="s-parts"><header id="participants"><h2>Participants &amp; fees</h2><span class="muted small" id="parttotal"></span></header><div class="body form">
        <div class="editor" id="parts">${d.participants.map(partRow).join('')}</div>
        <div class="btns"><button type="button" class="btn sm" data-add="parts">${icon('plus')}Add participant</button>
          <span style="display:flex;gap:6px;align-items:center"><input class="input" id="allfee" inputmode="decimal" placeholder="Fee" style="width:100px;min-height:36px;padding:6px 10px" aria-label="Fee for everyone"><button type="button" class="btn sm" id="setall">Set for everyone</button></span></div>
        <details><summary class="small" style="cursor:pointer;color:var(--blue);font-weight:600">Paste a list</summary>
          <div class="field" style="margin-top:8px"><textarea class="input" id="bulk" placeholder="One per line: Name, fee&#10;e.g. Jamie Tan, 1450"></textarea>
          <button type="button" class="btn sm" id="bulkadd" style="justify-self:start">Add to list</button></div></details>
        <div class="btns"><button class="btn primary" type="submit">Save participants</button></div></div></form>

      <form class="card" id="s-budget"><header id="budget"><h2>Budget plan</h2><span class="muted small" id="budtotal"></span></header><div class="body form">
        <p class="help small muted" style="margin:0">These are also the categories people choose from when logging an expense.</p>
        <div class="editor" id="bud">${d.budget.map(budRow).join('')}</div>
        <button type="button" class="btn sm" data-add="bud" style="justify-self:start">${icon('plus')}Add category</button>
        <div class="btns"><button class="btn primary" type="submit">Save budget</button></div></div></form>

      <form class="card" id="s-pass"><header><h2>Passcodes</h2></header><div class="body form">
        <p class="help small muted" style="margin:0">Changing a passcode signs out everyone using the old one.</p>
        <div class="row2"><div class="field"><label for="sp-ot">New OT passcode</label><input class="input" id="sp-ot" name="otPasscode" minlength="4" autocomplete="off"></div>
          <div class="field"><label for="sp-tr">New treasurer passcode</label><input class="input" id="sp-tr" name="treasurerPasscode" minlength="4" autocomplete="off"></div></div>
        <div class="btns"><button class="btn primary" type="submit">Change passcodes</button></div></div></form>

      <section class="card"><header><h2>Records</h2></header><div class="body"><div class="btns">
        ${d.trip.sheetUrl ? `<a class="btn" href="${esc(d.trip.sheetUrl)}" target="_blank" rel="noopener">${icon('ext')}Open Google Sheet</a>` : ''}
        ${d.trip.folderUrl ? `<a class="btn" href="${esc(d.trip.folderUrl)}" target="_blank" rel="noopener">${icon('ext')}Receipts folder</a>` : ''}
        <button class="btn" data-act="export">${icon('dl')}Download ledger (CSV)</button></div>
        <div class="btns" style="margin-top:12px">
        <button class="btn" data-act="archive">${d.trip.status === 'Archived' ? 'Un-archive trip' : 'Archive trip'}</button>
        <button class="btn danger" data-act="logout">${icon('logout')}Sign out</button></div>
        <p class="help small muted" style="margin:10px 0 0">Archiving hides the trip from the home page. Nothing is deleted.</p></div></section>
      </div></main>`;

    const templates = { fx: () => fxRow({ code: '', rate: '' }), mem: () => memberRow({ name: '', role: 'OT' }), parts: () => partRow({ name: '', fee: '' }), bud: () => budRow({ category: '', planned: '' }) };
    const totals = () => {
      const pt = $$('#parts [name=fee]').reduce((a, i) => a + (parseFloat(i.value) || 0), 0);
      const bt = $$('#bud [name=planned]').reduce((a, i) => a + (parseFloat(i.value) || 0), 0);
      $('#parttotal').textContent = $$('#parts .erow').length + ' people · ' + money(pt);
      $('#budtotal').textContent = money(bt) + ' planned';
    };
    app.querySelector('main').addEventListener('click', (ev) => {
      const add = ev.target.closest('[data-add]');
      if (add) { const box = $('#' + add.dataset.add); box.insertAdjacentHTML('beforeend', templates[add.dataset.add]()); $('.erow:last-child input', box).focus(); totals(); }
      const del = ev.target.closest('[data-del]');
      if (del) { del.closest('.erow').remove(); totals(); }
    });
    app.querySelector('main').addEventListener('input', totals);
    totals();
    $('#setall').onclick = () => { const v = $('#allfee').value; $$('#parts [name=fee]').forEach((i) => { i.value = v; }); totals(); };
    $('#bulkadd').onclick = () => {
      const lines = $('#bulk').value.split('\n').map((l) => l.trim()).filter(Boolean);
      lines.forEach((l) => {
        const m = l.match(/^(.*?)[,\t]\s*([\d.,]+)\s*$/);
        const name = m ? m[1].trim() : l, fee = m ? m[2].replace(/,/g, '') : $('#allfee').value;
        $('#parts').insertAdjacentHTML('beforeend', partRow({ name, fee }));
      });
      $('#bulk').value = ''; totals();
      toast(`Added ${lines.length}. Press “Save participants” to keep them.`);
    };

    const save = async (form, payload, msg) => {
      const btn = $('button[type=submit]', form), label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Saving…';
      try {
        const { __action, ...rest } = payload;
        const r = await api(__action || 'saveSettings', Object.assign({ token: session(st.tripId).token }, rest));
        toast(msg);
        return r || true;
      } catch (e) { handleErr(e); return null; } finally { btn.disabled = false; btn.textContent = label; }
    };
    $('#s-trip').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const currencies = $$('#fx .erow').map((r) => [$('[name=code]', r).value.trim().toUpperCase(), $('[name=rate]', r).value.trim()]).filter(([c]) => c).map(([c, r]) => c + '=' + r).join(', ');
      const settings = { name: f.name.value, startDate: f.startDate.value, endDate: f.endDate.value, homeCurrency: f.homeCurrency.value, currencies, requireApproval: f.requireApproval.checked ? 'Yes' : 'No' };
      if (await save(f, { settings }, 'Trip details saved')) { Object.assign(st.data.settings, settings, { homeCurrency: settings.homeCurrency.toUpperCase() }); st.data.trip.name = settings.name || st.data.trip.name; renderTopbar(st.tripId, 'setup'); refresh(true); }
    };
    $('#s-members').onsubmit = async (ev) => {
      ev.preventDefault();
      const members = $$('#mem .erow').map((r) => ({ name: $('[name=name]', r).value.trim(), role: $('[name=tr]', r).checked ? 'Treasurer' : 'OT' })).filter((m) => m.name);
      if (members.filter((m) => m.role === 'Treasurer').length !== 1) { toast('Pick exactly one treasurer.', true); return; }
      if (await save(ev.target, { members }, 'OT members saved')) { st.data.members = members; refresh(true); }
    };
    $('#s-parts').onsubmit = async (ev) => {
      ev.preventDefault();
      const participants = $$('#parts .erow').map((r) => ({ name: $('[name=name]', r).value.trim(), fee: parseFloat($('[name=fee]', r).value) || 0 })).filter((p) => p.name);
      if (await save(ev.target, { participants }, `${participants.length} participants saved`)) { st.data.participants = participants; refresh(true); }
    };
    $('#s-budget').onsubmit = async (ev) => {
      ev.preventDefault();
      const budget = $$('#bud .erow').map((r) => ({ category: $('[name=category]', r).value.trim(), planned: parseFloat($('[name=planned]', r).value) || 0 })).filter((b) => b.category);
      if (await save(ev.target, { budget }, 'Budget saved')) { st.data.budget = budget; refresh(true); }
    };
    $('#s-pass').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target, ot = f.otPasscode.value.trim(), tr = f.treasurerPasscode.value.trim();
      if (!ot && !tr) { toast('Type a new passcode first.', true); return; }
      if (!confirm('Change the passcode? Anyone using the old one will be signed out.')) return;
      const r = await save(f, { __action: 'changePasscodes', otPasscode: ot || undefined, treasurerPasscode: tr || undefined }, 'Passcode changed. Share the new one with your OT.');
      if (r && r.token) { setSession(st.tripId, Object.assign(session(st.tripId), { token: r.token })); f.reset(); }
    };
  }

  /* ------------------------------------------------------------------ CSV */
  function exportCsv() {
    const d = st.data, H = homeCur();
    const cols = [['date', 'Date'], ['type', 'Type'], ['description', 'Description'], ['category', 'Category'], ['amount', 'Amount'], ['currency', 'Currency'], ['home', 'Amount (' + H + ')'],
      ['person', 'Paid / received by (from)'], ['to', 'To'], ['participant', 'Participant'], ['status', 'Status'], ['receipt', 'Receipt'], ['notes', 'Notes'], ['loggedBy', 'Logged by'], ['loggedAt', 'Logged at']];
    const q = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = d.entries.slice().sort((a, b) => a.date.localeCompare(b.date)).map((e) => cols.map(([k]) => q(e[k])).join(','));
    const csv = '﻿' + [cols.map((c) => q(c[1])).join(',')].concat(rows).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = (d.trip.name || 'trip').replace(/[^\w-]+/g, '-') + '-ledger-' + today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ------------------------------------------------------------------ global events */
  document.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'open') { ev.preventDefault(); openEntry(el.dataset.id); }
    else if (act === 'close') closeSheet();
    else if (act === 'refresh') { ev.preventDefault(); if (st.tripId) { st.rendered = false; refresh(true); } else route(); }
    else if (act === 'status') setStatus([el.dataset.id], el.dataset.s);
    else if (act === 'approve-all') {
      const ids = st.data.entries.filter((e) => e.status === 'Pending').map((e) => e.id);
      if (ids.length && confirm(`Approve all ${ids.length} pending entries?`)) setStatus(ids, 'Approved');
    }
    else if (act === 'delete') deleteEntry(el.dataset.id);
    else if (act === 'export') exportCsv();
    else if (act === 'logout') { if (confirm('Sign out of this trip on this device?')) signOut(st.tripId); }
    else if (act === 'archive') {
      const next = st.data.trip.status === 'Archived' ? 'Active' : 'Archived';
      try { await api('setTripStatus', { token: session(st.tripId).token, status: next }); st.data.trip.status = next; toast(next === 'Archived' ? 'Trip archived' : 'Trip restored'); renderView(); } catch (e) { handleErr(e); }
    }
    else if (act === 'reset-demo') { ev.preventDefault(); if (confirm('Reset the demo data?')) { window.RoversDemo.reset(); Object.keys(localStorage).filter((k) => k.startsWith('rtm.demo.')).forEach((k) => localStorage.removeItem(k)); st.tripId = null; st.data = null; location.hash = '#/'; route(); } }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && st.tripId && Date.now() - st.lastFetch > 30000) refresh();
  });
  window.addEventListener('hashchange', route);

  route();
})();
