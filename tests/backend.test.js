// Run: node tests/backend.test.js
const assert = require('assert');
const { makeEnv } = require('./gas-mock');

const { api, store } = makeEnv();
store.ui = {
  Button: { OK: 'OK', YES: 'YES' }, ButtonSet: { OK: 'OK', OK_CANCEL: 'OC', YES_NO: 'YN' },
  prompt: () => ({ getSelectedButton: () => 'OK', getResponseText: () => 'admin-pass' }),
  alert: () => 'YES',
};

const call = (action, payload) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify({ action, payload }) } }).text);
const ok = (action, payload) => {
  const r = call(action, payload);
  if (!r.ok) throw new Error(`${action} failed: ${r.error}`);
  return r.data;
};
const err = (action, payload, re) => {
  const r = call(action, payload);
  assert.strictEqual(r.ok, false, `${action} should fail`);
  if (re) assert.match(r.error, re);
  return r;
};
let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('  ✓ ' + name); };

console.log('Backend tests');

t('not set up yet → friendly error', () => err('listTrips', {}, /not set up/));

api.setupBackend();

t('setup creates registry + folder', () => {
  assert.ok(store.props.REGISTRY_ID && store.props.SECRET && store.props.ROOT_FOLDER_ID);
  assert.ok(store.active.getSheetByName('Trips'));
  assert.strictEqual(store.active.getSheets().length, 1);
});

t('createTrip validates admin passcode', () => err('createTrip', { adminPasscode: 'nope', name: 'X' }, /admin passcode/));
t('createTrip rejects equal passcodes', () => err('createTrip', {
  adminPasscode: 'admin-pass', name: 'X', otPasscode: 'aaaa', treasurerPasscode: 'aaaa', treasurerName: 'T',
}, /different/));

const trip = ok('createTrip', {
  adminPasscode: 'admin-pass', name: 'Winter 2026 Korea', startDate: '2026-12-28', endDate: '2027-01-08',
  homeCurrency: 'sgd', currencies: 'KRW=1050', otPasscode: 'rovers-ot', treasurerPasscode: 'rovers-tr',
  treasurerName: 'Tessa', members: ['Alice', 'Ben', 'Tessa', ''],
});

t('createTrip builds a fresh spreadsheet', () => {
  const ss = store.spreadsheets[Object.keys(store.spreadsheets).pop()];
  const names = ss.getSheets().map((s) => s.getName());
  assert.deepStrictEqual(names, ['Summary', 'Ledger', 'Members', 'Participants', 'Budget', 'Settings', 'Audit log']);
  assert.ok(Object.values(ss.getSheetByName('Summary').formulas).some((f) => f.includes('SUMIFS')));
  assert.strictEqual(ss.getSheetByName('Members').getLastRow(), 4);
});

t('listTrips shows the trip', () => {
  const { trips } = ok('listTrips', {});
  assert.strictEqual(trips.length, 1);
  assert.strictEqual(trips[0].name, 'Winter 2026 Korea');
  assert.strictEqual(trips[0].otHash, undefined, 'no secrets leak');
});

t('login: wrong passcode', () => err('login', { tripId: trip.id, passcode: 'x' }, /Wrong passcode/));

let otTok, trTok, benTok;
t('login: OT passcode → pick name → token', () => {
  const step1 = ok('login', { tripId: trip.id, passcode: 'rovers-ot' });
  assert.strictEqual(step1.needName, true);
  assert.deepStrictEqual(step1.members.map((m) => m.name), ['Tessa', 'Alice', 'Ben']);
  const step2 = ok('login', { tripId: trip.id, passcode: 'rovers-ot', name: 'Alice' });
  assert.strictEqual(step2.role, 'ot');
  otTok = step2.token;
  benTok = ok('login', { tripId: trip.id, passcode: 'rovers-ot', name: 'Ben' }).token;
  trTok = ok('login', { tripId: trip.id, passcode: 'rovers-tr', name: 'Tessa' }).token;
});

t('tampered token rejected', () => {
  const [b, s] = otTok.split('.');
  err('getTrip', { token: b + 'x.' + s }, /sign in/);
});

t('OT cannot save settings', () => err('saveSettings', { token: otTok, participants: [] }, /Only the treasurer/));

t('treasurer saves participants + budget', () => {
  ok('saveSettings', {
    token: trTok,
    participants: [{ name: 'Pat', fee: 1500 }, { name: 'Quinn', fee: '1,500' }],
    budget: [{ category: 'Flights', planned: 6000 }, { category: 'Accommodation', planned: 4000 }, { category: 'Ground transport', planned: 800 }],
  });
  const d = ok('getTrip', { token: trTok });
  assert.strictEqual(d.participants[1].fee, 1500);
  assert.strictEqual(d.budget.length, 3);
  assert.ok(d.trip.sheetUrl);
});

t('settings validation: exactly one treasurer', () => err('saveSettings', {
  token: trTok, members: [{ name: 'A', role: 'OT' }],
}, /Exactly one/));

let e1, e2;
t('income by treasurer is auto-approved', () => {
  e1 = ok('saveEntry', { token: trTok, entry: { type: 'Income', date: '2026-11-30', amount: 1500, currency: 'SGD', person: 'Tessa', participant: 'Pat' } }).entry;
  assert.strictEqual(e1.status, 'Approved');
  assert.strictEqual(e1.description, 'Trip fee');
  assert.strictEqual(e1.date, '2026-11-30');
});

t('OT expense in KRW goes to Pending, with receipt', () => {
  e2 = ok('saveEntry', {
    token: otTok,
    entry: { type: 'Expense', date: '2026-12-29', amount: 38000, currency: 'KRW', home: 36.8, person: 'Alice', category: 'Ground transport', description: '=Taxi to Sokcho' },
    receipt: { name: 'r.jpg', mimeType: 'image/jpeg', data: Buffer.from('fake').toString('base64') },
  }).entry;
  assert.strictEqual(e2.status, 'Pending');
  assert.ok(e2.receipt.startsWith('https://drive.google.com/file/d/'));
  const d = ok('getTrip', { token: otTok });
  const got = d.entries.find((x) => x.id === e2.id);
  assert.strictEqual(got.description, '=Taxi to Sokcho', 'formula-looking text stored as text');
  assert.strictEqual(got.home, 36.8);
  assert.strictEqual(d.trip.sheetUrl, null, 'OT does not get sheet link');
});

t('foreign amount without home amount is rejected', () => err('saveEntry', {
  token: otTok, entry: { type: 'Expense', date: '2026-12-29', amount: 1000, currency: 'KRW', person: 'Alice', category: 'Food', description: 'x' },
}, /amount in SGD/));

t('unknown person rejected', () => err('saveEntry', {
  token: otTok, entry: { type: 'Expense', date: '2026-12-29', amount: 10, currency: 'SGD', person: 'Zed', category: 'Food', description: 'x' },
}, /not on the OT list/));

t('Ben cannot edit or delete Alice\'s entry', () => {
  err('saveEntry', { token: benTok, entry: Object.assign({}, e2, { amount: 1 }) }, /Only the treasurer/);
  err('deleteEntry', { token: benTok, id: e2.id }, /Only the treasurer/);
});

t('Alice can edit her pending entry; receipt kept', () => {
  const upd = ok('saveEntry', { token: otTok, entry: Object.assign({}, e2, { description: 'Taxi to Sokcho' }) }).entry;
  assert.strictEqual(upd.id, e2.id);
  assert.strictEqual(upd.receipt, e2.receipt);
  assert.strictEqual(upd.loggedBy, 'Alice');
});

t('treasurer approves; Alice can no longer edit', () => {
  assert.strictEqual(ok('setStatus', { token: trTok, ids: [e2.id], status: 'Approved' }).updated, 1);
  err('saveEntry', { token: otTok, entry: Object.assign({}, e2, { amount: 1 }) }, /Only the treasurer/);
});

t('transfer needs two different people', () => err('saveEntry', {
  token: trTok, entry: { type: 'Transfer', date: '2026-12-30', amount: 36.8, currency: 'SGD', person: 'Tessa', to: 'Tessa' },
}, /two different/));

t('reimbursement transfer saved', () => {
  const tr = ok('saveEntry', { token: trTok, entry: { type: 'Transfer', date: '2026-12-30', amount: 36.8, currency: 'SGD', person: 'Tessa', to: 'Alice' } }).entry;
  assert.strictEqual(tr.description, 'Reimbursement');
  assert.strictEqual(tr.category, 'Reimbursement');
});

t('treasurer deletes an entry; audit log records it', () => {
  const x = ok('saveEntry', { token: benTok, entry: { type: 'Expense', date: '2026-12-31', amount: 12, currency: 'SGD', person: 'Ben', category: 'Food', description: 'Snacks' } }).entry;
  ok('deleteEntry', { token: trTok, id: x.id });
  const d = ok('getTrip', { token: trTok });
  assert.ok(!d.entries.some((y) => y.id === x.id));
  const ss = store.spreadsheets[Object.keys(store.spreadsheets).pop()];
  const auditRows = ss.getSheetByName('Audit log').getLastRow() - 1;
  assert.ok(auditRows >= 7, 'audit rows: ' + auditRows);
});

t('settings round-trip (dates + approval toggle + rename)', () => {
  ok('saveSettings', { token: trTok, settings: { name: 'Korea Winter 26', requireApproval: 'No', startDate: '2026-12-27' } });
  const d = ok('getTrip', { token: trTok });
  assert.strictEqual(d.settings.name, 'Korea Winter 26');
  assert.strictEqual(d.settings.requireApproval, 'No');
  assert.strictEqual(d.settings.startDate, '2026-12-27');
  assert.strictEqual(d.settings.currencies, 'KRW=1050');
  assert.strictEqual(ok('listTrips', {}).trips[0].name, 'Korea Winter 26');
  const auto = ok('saveEntry', { token: benTok, entry: { type: 'Expense', date: '2026-12-31', amount: 12, currency: 'SGD', person: 'Ben', category: 'Food', description: 'Snacks' } }).entry;
  assert.strictEqual(auto.status, 'Approved', 'no approval needed now');
});

t('changing OT passcode logs OT out, keeps treasurer in', () => {
  const r = ok('changePasscodes', { token: trTok, otPasscode: 'new-ot-pass' });
  err('getTrip', { token: otTok }, /passcode was changed/);
  ok('getTrip', { token: trTok });
  trTok = r.token;
  ok('login', { tripId: trip.id, passcode: 'new-ot-pass', name: 'Ben' });
});

t('second trip copies budget lines from first', () => {
  const t2 = ok('createTrip', {
    adminPasscode: 'admin-pass', name: 'Taiwan Summer 27', otPasscode: 'aaaa1', treasurerPasscode: 'bbbb1',
    treasurerName: 'Ben', members: [], copyFromTripId: trip.id,
  });
  const tok = ok('login', { tripId: t2.id, passcode: 'bbbb1', name: 'Ben' }).token;
  const d = ok('getTrip', { token: tok });
  assert.deepStrictEqual(d.budget.map((b) => b.category), ['Flights', 'Accommodation', 'Ground transport']);
  assert.ok(d.budget.every((b) => b.planned === 0));
  assert.strictEqual(d.entries.length, 0, 'fresh ledger');
  assert.strictEqual(d.settings.currencies, 'KRW=1050');
});

t('archive hides trip from list', () => {
  ok('setTripStatus', { token: trTok, status: 'Archived' });
  assert.strictEqual(ok('listTrips', {}).trips.length, 1);
  assert.strictEqual(ok('listTrips', { all: true }).trips.length, 2);
});

t('login throttles after repeated failures', () => {
  for (let i = 0; i < 8; i++) call('login', { tripId: trip.id, passcode: 'bad' });
  err('login', { tripId: trip.id, passcode: 'new-ot-pass' }, /Too many/);
});

console.log(`\n${passed} passed`);
