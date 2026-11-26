/* Demo backend: mirrors the Apps Script API in the browser (localStorage),
   so the site can be tried before the Google Sheet is set up.
   Demo passcodes: OT "demo", treasurer "treasurer", admin "admin". */
(() => {
  'use strict';
  const KEY = 'rtm.demo.db';
  const TZ = 'Asia/Singapore';
  const dayStr = (offset) => {
    const d = new Date(Date.now() + offset * 864e5);
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  const RECEIPT = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#fffdf6"/><text x="150" y="60" font-family="monospace" font-size="20" text-anchor="middle">SAMPLE RECEIPT</text><g font-family="monospace" font-size="14" fill="#555"><text x="30" y="120">Item ............ 1</text><text x="30" y="150">Qty ............. 1</text><text x="30" y="180">Total ........ paid</text></g><text x="150" y="360" font-family="monospace" font-size="12" text-anchor="middle" fill="#999">demo data</text></svg>');

  function seed() {
    const fee = 1180, rate = 1050;
    const participants = ['Aaron Lee', 'Bryan Goh', 'Cheryl Ong', 'Darren Yeo', 'Elaine Chua', 'Farhan Ismail', 'Grace Lim', 'Hui Min Teo',
      'Isaac Wong', 'Jasmine Koh', 'Kelvin Ng', 'Li Ting Ho', 'Marcus Tay', 'Nadia Rahman', 'Owen Seah', 'Priya Nair',
      'Qi Hui Low', 'Ryan Chan', 'Sarah Lau', 'Timothy Ang'].map((name) => ({ name, fee, notes: '' }));
    let n = 0;
    const E = (o) => Object.assign({
      id: 'D' + (++n).toString().padStart(4, '0'), category: '', amount: o.home, currency: 'SGD', to: '', participant: '',
      status: 'Approved', receipt: '', notes: '', loggedAt: new Date(Date.now() - (60 - n) * 36e5).toISOString(),
    }, o, { date: dayStr(o.d), updatedAt: '' });
    const K = (krw) => ({ amount: krw, currency: 'KRW', home: r2(krw / rate) });
    const entries = [];
    participants.slice(0, 15).forEach((p, i) => entries.push(E({ d: -40 + i, type: 'Income', description: 'Trip fee', category: 'Participant fees', home: fee, person: 'Tessa Lim', participant: p.name, loggedBy: 'Tessa Lim' })));
    entries.push(E({ d: -30, type: 'Income', description: 'Trip fee (cash)', category: 'Participant fees', home: fee, person: 'Ben Koh', participant: 'Priya Nair', loggedBy: 'Ben Koh' }));
    entries.push(E({ d: -29, type: 'Income', description: 'Trip fee (cash)', category: 'Participant fees', home: fee, person: 'Ben Koh', participant: 'Qi Hui Low', loggedBy: 'Ben Koh' }));
    entries.push(E({ d: -25, type: 'Income', description: 'Trip fee, first half', category: 'Participant fees', home: 600, person: 'Tessa Lim', participant: 'Ryan Chan', loggedBy: 'Tessa Lim' }));
    entries.push(E({ d: -45, type: 'Expense', description: 'Flights SIN–ICN return (24 pax)', category: 'Flights', home: 10400, person: 'Tessa Lim', loggedBy: 'Tessa Lim', receipt: RECEIPT }));
    entries.push(E({ d: -38, type: 'Expense', description: 'Seoul hostel deposit', category: 'Accommodation', home: 2400, person: 'Tessa Lim', loggedBy: 'Tessa Lim', receipt: RECEIPT }));
    entries.push(E({ d: -36, type: 'Expense', description: 'Sokcho guesthouse deposit', category: 'Accommodation', home: 1100, person: 'Tessa Lim', loggedBy: 'Tessa Lim' }));
    entries.push(E({ d: -20, type: 'Expense', description: 'Group travel insurance', category: 'Insurance', home: 640, person: 'Tessa Lim', loggedBy: 'Tessa Lim', receipt: RECEIPT }));
    entries.push(E({ d: -12, type: 'Expense', description: 'First-aid kit + hand warmers', category: 'Gear & supplies', home: 86.4, person: 'Alicia Ng', loggedBy: 'Alicia Ng', receipt: RECEIPT }));
    entries.push(E({ d: -10, type: 'Transfer', description: 'Reimbursement', category: 'Reimbursement', home: 86.4, person: 'Tessa Lim', to: 'Alicia Ng', loggedBy: 'Tessa Lim' }));
    entries.push(E({ d: -9, type: 'Transfer', description: 'Reimbursement', category: 'Reimbursement', home: 1180, person: 'Ben Koh', to: 'Tessa Lim', loggedBy: 'Ben Koh', notes: 'Handed over Priya’s cash' }));
    entries.push(E(Object.assign({ d: -3, type: 'Expense', description: 'T-money cards for group', category: 'Ground transport', person: 'Alicia Ng', loggedBy: 'Alicia Ng', receipt: RECEIPT }, K(680000))));
    entries.push(E(Object.assign({ d: -3, type: 'Expense', description: 'Gwangjang Market dinner', category: 'Food', person: 'Ben Koh', loggedBy: 'Ben Koh' }, K(412000))));
    entries.push(E(Object.assign({ d: -2, type: 'Expense', description: 'Group dinner, Hongdae', category: 'Food', person: 'Tessa Lim', loggedBy: 'Tessa Lim' }, K(520000))));
    entries.push(E({ d: -2, type: 'Expense', description: 'Souvenirs', category: 'Admin & misc', home: 45, person: 'Ben Koh', loggedBy: 'Ben Koh', status: 'Rejected', notes: 'Personal purchase, not a trip cost' }));
    entries.push(E(Object.assign({ d: -1, type: 'Expense', description: 'Express bus to Sokcho', category: 'Ground transport', person: 'Chloe Tan', loggedBy: 'Chloe Tan', status: 'Pending', receipt: RECEIPT }, K(371000))));
    entries.push(E(Object.assign({ d: 0, type: 'Expense', description: 'Seoraksan cable car tickets', category: 'Activities & entry fees', person: 'Alicia Ng', loggedBy: 'Alicia Ng', status: 'Pending' }, K(300000))));

    return {
      trips: [{
        id: 'winter-korea-demo', name: 'Winter Trip: Seoul & Sokcho (demo)', status: 'Active', createdAt: dayStr(-50), ot: 'demo', tr: 'treasurer',
        settings: { name: 'Winter Trip: Seoul & Sokcho (demo)', startDate: dayStr(-4), endDate: dayStr(5), homeCurrency: 'SGD', currencies: 'KRW=' + rate, requireApproval: 'Yes' },
        members: [{ name: 'Tessa Lim', role: 'Treasurer' }, { name: 'Alicia Ng', role: 'OT' }, { name: 'Ben Koh', role: 'OT' }, { name: 'Chloe Tan', role: 'OT' }],
        participants,
        budget: [['Flights', 10400], ['Accommodation', 5600], ['Ground transport', 1500], ['Food', 3000], ['Activities & entry fees', 1200], ['Insurance', 640], ['Gear & supplies', 300], ['Admin & misc', 200]]
          .map(([category, planned]) => ({ category, planned, notes: '' })),
        entries,
      }],
    };
  }

  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.trips) return d; } catch { /* ignore */ } return seed(); };
  const save = (db) => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* full */ } };
  const fail = (msg, code) => { throw Object.assign(new Error(msg), { code }); };
  const tok = (t, r, n) => 'demo.' + btoa(unescape(encodeURIComponent(JSON.stringify({ t: t.id, r, n, v: r === 'treasurer' ? t.tr : t.ot }))));

  function auth(db, p, trOnly) {
    let pl;
    try { pl = JSON.parse(decodeURIComponent(escape(atob(String(p.token).slice(5))))); } catch { fail('Please sign in again.', 'AUTH'); }
    const t = db.trips.find((x) => x.id === pl.t);
    if (!t) fail('This trip no longer exists.', 'AUTH');
    if ((pl.r === 'treasurer' ? t.tr : t.ot) !== pl.v) fail('The passcode was changed. Please sign in again.', 'AUTH');
    if (trOnly && pl.r !== 'treasurer') fail('Only the treasurer can do this.');
    return { t, role: pl.r, name: pl.n };
  }

  const A = {
    listTrips(db, p) {
      return { trips: db.trips.filter((t) => p.all || t.status !== 'Archived').map((t) => ({ id: t.id, name: t.name, status: t.status, createdAt: t.createdAt })).reverse() };
    },
    login(db, p) {
      const t = db.trips.find((x) => x.id === p.tripId);
      if (!t) fail('Trip not found.');
      const role = p.passcode === t.tr ? 'treasurer' : p.passcode === t.ot ? 'ot' : null;
      if (!role) fail('Wrong passcode.');
      if (!p.name) return { needName: true, role, members: t.members };
      if (!t.members.some((m) => m.name === p.name)) fail('Pick your name from the list.');
      return { token: tok(t, role, p.name), role, name: p.name };
    },
    createTrip(db, p) {
      if (p.adminPasscode !== 'admin') fail('Wrong admin passcode. (In the demo it is “admin”.)');
      if (!String(p.name || '').trim()) fail('Give the trip a name.');
      if (String(p.otPasscode || '').length < 4 || String(p.treasurerPasscode || '').length < 4) fail('Passcodes need at least 4 characters.');
      if (p.otPasscode === p.treasurerPasscode) fail('The OT and treasurer passcodes must be different.');
      if (!String(p.treasurerName || '').trim()) fail('Name the trip treasurer.');
      const src = db.trips.find((t) => t.id === p.copyFromTripId);
      const id = String(p.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30) + '-' + Math.random().toString(36).slice(2, 6);
      const tn = p.treasurerName.trim();
      db.trips.push({
        id, name: p.name.trim(), status: 'Active', createdAt: dayStr(0), ot: p.otPasscode, tr: p.treasurerPasscode,
        settings: { name: p.name.trim(), startDate: p.startDate || '', endDate: p.endDate || '', homeCurrency: (p.homeCurrency || 'SGD').toUpperCase(), currencies: p.currencies || (src ? src.settings.currencies : ''), requireApproval: p.requireApproval === false ? 'No' : 'Yes' },
        members: [{ name: tn, role: 'Treasurer' }].concat((p.members || []).filter((m) => m && m !== tn).map((m) => ({ name: m, role: 'OT' }))),
        participants: [],
        budget: src ? src.budget.map((b) => ({ category: b.category, planned: p.copyAmounts ? b.planned : 0, notes: '' }))
          : ['Flights', 'Accommodation', 'Ground transport', 'Food', 'Activities & entry fees', 'Insurance', 'Gear & supplies', 'Admin & misc'].map((c) => ({ category: c, planned: 0, notes: '' })),
        entries: [],
      });
      return { id, name: p.name.trim(), sheetUrl: null };
    },
    getTrip(db, p) {
      const a = auth(db, p);
      const t = a.t;
      return {
        trip: { id: t.id, name: t.name, status: t.status, sheetUrl: null, folderUrl: null },
        me: { name: a.name, role: a.role }, settings: t.settings, members: t.members, participants: t.participants,
        budget: t.budget, entries: t.entries, serverTime: new Date().toISOString(),
      };
    },
    saveEntry(db, p) {
      const a = auth(db, p), t = a.t, e = p.entry || {}, isT = a.role === 'treasurer';
      const names = t.members.map((m) => m.name);
      if (!['Income', 'Expense', 'Transfer'].includes(e.type)) fail('Choose Income, Expense or Transfer.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) fail('Enter a valid date.');
      if (!Number(e.amount) || !Number(e.home)) fail('Enter an amount.');
      if (e.type !== 'Expense' && (e.amount < 0 || e.home < 0)) fail('Income and transfers must be positive amounts.');
      if (!names.includes(e.person)) fail(e.person + ' is not on the OT list for this trip.');
      if (e.type === 'Transfer' && (!names.includes(e.to) || e.to === e.person)) fail('A transfer needs two different people.');
      if (e.type === 'Expense' && !e.category) fail('Pick a category.');
      const ex = e.id ? t.entries.find((x) => x.id === e.id) : null;
      if (e.id && !ex) fail('That entry no longer exists.');
      if (ex && !isT && (ex.loggedBy !== a.name || ex.status === 'Approved')) fail('Only the treasurer can change approved entries or entries logged by someone else.');
      let receipt = ex ? ex.receipt : '';
      if (p.removeReceipt) receipt = '';
      if (p.receipt && p.receipt.data) receipt = p.receipt.mimeType.startsWith('image/') && p.receipt.data.length < 500000 ? 'data:' + p.receipt.mimeType + ';base64,' + p.receipt.data : RECEIPT;
      const now = new Date().toISOString();
      const row = {
        id: ex ? ex.id : 'D' + Date.now().toString(36).toUpperCase(), date: e.date, type: e.type,
        description: e.description || (e.type === 'Transfer' ? 'Reimbursement' : ''),
        category: e.type === 'Expense' ? e.category : (e.type === 'Income' ? (e.participant ? 'Participant fees' : 'Other income') : 'Reimbursement'),
        amount: r2(+e.amount), currency: e.currency, home: r2(+e.home), person: e.person, to: e.type === 'Transfer' ? e.to : '',
        participant: e.type === 'Income' ? (e.participant || '') : '',
        status: isT ? (ex ? ex.status : 'Approved') : (t.settings.requireApproval === 'No' ? 'Approved' : 'Pending'),
        receipt, notes: e.notes || '', loggedBy: ex ? ex.loggedBy : a.name, loggedAt: ex ? ex.loggedAt : now, updatedAt: now,
      };
      if (!row.description) fail('Add a short description.');
      if (ex) Object.assign(ex, row); else t.entries.push(row);
      return { entry: row };
    },
    deleteEntry(db, p) {
      const a = auth(db, p), ex = a.t.entries.find((x) => x.id === p.id);
      if (!ex) fail('That entry no longer exists.');
      if (a.role !== 'treasurer' && (ex.loggedBy !== a.name || ex.status === 'Approved')) fail('Only the treasurer can delete approved entries or entries logged by someone else.');
      a.t.entries = a.t.entries.filter((x) => x.id !== p.id);
      return { id: p.id };
    },
    setStatus(db, p) {
      const a = auth(db, p, true);
      let n = 0;
      a.t.entries.forEach((e) => { if ((p.ids || []).includes(e.id)) { e.status = p.status; n++; } });
      return { updated: n };
    },
    saveSettings(db, p) {
      const a = auth(db, p, true), t = a.t;
      if (p.members) {
        if (p.members.filter((m) => m.role === 'Treasurer').length !== 1) fail('Exactly one person must be the treasurer.');
        if (new Set(p.members.map((m) => m.name)).size !== p.members.length) fail('Two OT members have the same name.');
        t.members = p.members;
      }
      if (p.participants) {
        if (new Set(p.participants.map((m) => m.name)).size !== p.participants.length) fail('Two participants have the same name.');
        t.participants = p.participants.map((x) => ({ name: x.name, fee: r2(+x.fee || 0), notes: x.notes || '' }));
      }
      if (p.budget) {
        if (new Set(p.budget.map((m) => m.category)).size !== p.budget.length) fail('Two budget lines have the same category.');
        t.budget = p.budget.map((x) => ({ category: x.category, planned: r2(+x.planned || 0), notes: x.notes || '' }));
      }
      if (p.settings) {
        const s = p.settings;
        if (s.homeCurrency && !/^[A-Za-z]{3}$/.test(s.homeCurrency)) fail('Currency codes have 3 letters, e.g. SGD or KRW.');
        Object.assign(t.settings, s, { homeCurrency: (s.homeCurrency || t.settings.homeCurrency).toUpperCase() });
        if (s.name) t.name = s.name;
      }
      return { saved: true };
    },
    changePasscodes(db, p) {
      const a = auth(db, p, true), t = a.t;
      const ot = p.otPasscode || t.ot, tr = p.treasurerPasscode || t.tr;
      if (ot.length < 4 || tr.length < 4) fail('Passcodes need at least 4 characters.');
      if (ot === tr) fail('The OT and treasurer passcodes must be different.');
      t.ot = ot; t.tr = tr;
      return { token: tok(t, 'treasurer', a.name) };
    },
    setTripStatus(db, p) {
      const a = auth(db, p, true);
      a.t.status = p.status === 'Archived' ? 'Archived' : 'Active';
      return { status: a.t.status };
    },
  };

  window.RoversDemo = {
    async call(action, payload) {
      await new Promise((r) => setTimeout(r, 180 + Math.random() * 220));
      const fn = A[action];
      if (!fn) fail('Unknown action: ' + action);
      const db = load();
      const out = fn(db, payload);
      save(db);
      return JSON.parse(JSON.stringify(out));
    },
    reset() { localStorage.removeItem(KEY); },
  };
})();
