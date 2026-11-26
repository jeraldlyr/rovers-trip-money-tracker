/**
 * Rovers Trip Money: backend (Google Apps Script)
 * ------------------------------------------------
 * Paste this whole file into the Apps Script editor of your master
 * "Rovers Trip Money" Google Sheet (Extensions > Apps Script), then follow
 * the README. Every trip gets its own fresh spreadsheet + receipts folder,
 * created by this script when you press "New trip" in the website.
 */

const APP = { name: 'Rovers Trip Money', version: '1.0.0', tokenDays: 45 };

const TAB = {
  TRIPS: 'Trips', SUMMARY: 'Summary', LEDGER: 'Ledger', MEMBERS: 'Members',
  PARTICIPANTS: 'Participants', BUDGET: 'Budget', SETTINGS: 'Settings', AUDIT: 'Audit log',
};

const TRIP_COLS = [
  ['id', 'Trip ID'], ['name', 'Trip name'], ['status', 'Status'], ['createdAt', 'Created'],
  ['sheetUrl', 'Spreadsheet'], ['sheetId', 'Spreadsheet ID'], ['folderId', 'Folder ID'],
  ['receiptsId', 'Receipts folder ID'], ['salt', 'Salt'], ['otHash', 'OT passcode hash'],
  ['trHash', 'Treasurer passcode hash'],
];

const LEDGER_COLS = [
  ['id', 'ID'], ['date', 'Date'], ['type', 'Type'], ['description', 'Description'],
  ['category', 'Category'], ['amount', 'Amount'], ['currency', 'Currency'], ['home', 'Home amount'],
  ['person', 'Paid / received by (transfer: from)'], ['to', 'Transfer to'],
  ['participant', 'Participant (fees)'], ['status', 'Status'], ['receipt', 'Receipt'],
  ['notes', 'Notes'], ['loggedBy', 'Logged by'], ['loggedAt', 'Logged at'], ['updatedAt', 'Updated at'],
];
const MEMBER_COLS = [['name', 'Name'], ['role', 'Role']];
const PARTICIPANT_COLS = [['name', 'Name'], ['fee', 'Fee due'], ['notes', 'Notes']];
const BUDGET_COLS = [['category', 'Category'], ['planned', 'Planned'], ['notes', 'Notes']];
const AUDIT_COLS = [['at', 'When'], ['who', 'Who'], ['action', 'Action'], ['entryId', 'Entry ID'], ['details', 'Details']];

const SETTING_KEYS = [
  ['name', 'Trip name'], ['startDate', 'Start date'], ['endDate', 'End date'],
  ['homeCurrency', 'Home currency'], ['currencies', 'Foreign currencies (1 home = x foreign)'],
  ['requireApproval', 'OT entries need treasurer approval (Yes/No)'],
];

const TYPES = ['Income', 'Expense', 'Transfer'];
const STATUSES = ['Pending', 'Approved', 'Rejected'];
const ROLES = ['Treasurer', 'OT'];
const DEFAULT_CATEGORIES = [
  'Flights', 'Accommodation', 'Ground transport', 'Food', 'Activities & entry fees',
  'Insurance', 'Gear & supplies', 'Admin & misc',
];

/* ======================================================================
 * Web entry points
 * ==================================================================== */

function doGet() {
  return json_({ ok: true, app: APP.name, version: APP.version, ready: !!prop_('REGISTRY_ID') });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Bad request.' });
  }
  const fn = ACTIONS[req.action];
  if (!fn) return json_({ ok: false, error: 'Unknown action: ' + req.action });
  try {
    return json_({ ok: true, data: fn(req.payload || {}) });
  } catch (err) {
    if (!err || !err.userFacing) console.error(err && err.stack ? err.stack : err);
    return json_({
      ok: false,
      error: err && err.userFacing ? err.message : 'Server error: ' + (err && err.message),
      code: (err && err.code) || null,
    });
  }
}

const ACTIONS = {
  ping: () => ({ app: APP.name, version: APP.version, ready: !!prop_('REGISTRY_ID') }),
  listTrips: listTrips,
  login: login,
  createTrip: createTrip,
  getTrip: getTrip,
  saveEntry: saveEntry,
  deleteEntry: deleteEntry,
  setStatus: setStatus,
  saveSettings: saveSettings,
  changePasscodes: changePasscodes,
  setTripStatus: setTripStatus,
};

/* ======================================================================
 * Actions
 * ==================================================================== */

function listTrips(p) {
  const trips = readTable_(registry_(), TRIP_COLS)
    .filter(t => t.id && (p.all || t.status !== 'Archived'))
    .map(t => ({ id: String(t.id), name: String(t.name), status: String(t.status || 'Active'), createdAt: iso_(t.createdAt) }));
  trips.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  return { trips: trips };
}

function login(p) {
  const trip = findTrip_(p.tripId);
  if (!trip) fail_('Trip not found.');
  const th = throttle_('login:' + trip.id);
  const hash = sha_(trip.salt + String(p.passcode || ''));
  const role = hash === trip.trHash ? 'treasurer' : hash === trip.otHash ? 'ot' : null;
  if (!role) { th.failed(); fail_('Wrong passcode.'); }
  th.cleared();
  const ss = SpreadsheetApp.openById(trip.sheetId);
  const members = readMembers_(ss);
  if (!p.name) return { needName: true, role: role, members: members };
  const me = members.find(m => m.name === p.name);
  if (!me) fail_('Pick your name from the list.');
  return { token: makeToken_(trip, role, me.name), role: role, name: me.name };
}

function createTrip(p) {
  checkAdmin_(p.adminPasscode);
  const name = clean_(p.name, 80);
  if (!name) fail_('Give the trip a name.');
  const ot = String(p.otPasscode || ''), tr = String(p.treasurerPasscode || '');
  if (ot.length < 4 || tr.length < 4) fail_('Passcodes need at least 4 characters.');
  if (ot === tr) fail_('The OT and treasurer passcodes must be different.');
  const treasurer = clean_(p.treasurerName, 60);
  if (!treasurer) fail_('Name the trip treasurer.');
  const others = uniq_((p.members || []).map(m => clean_(m, 60)).filter(m => m && m !== treasurer));
  const home = currencyCode_(p.homeCurrency || 'SGD');

  // Optional: reuse budget lines / members from a previous trip.
  let budget = DEFAULT_CATEGORIES.map(c => ({ category: c, planned: 0, notes: '' }));
  let currencies = clean_(p.currencies, 200);
  if (p.copyFromTripId) {
    const src = findTrip_(p.copyFromTripId);
    if (src) {
      const sss = SpreadsheetApp.openById(src.sheetId);
      const srcBudget = readTable_(sss.getSheetByName(TAB.BUDGET), BUDGET_COLS).filter(b => b.category);
      if (srcBudget.length) {
        budget = srcBudget.map(b => ({ category: b.category, planned: p.copyAmounts ? num_(b.planned) : 0, notes: b.notes }));
      }
      if (!currencies) currencies = readSettings_(sss).currencies || '';
    }
  }

  return withLock_(() => {
    const root = DriveApp.getFolderById(prop_('ROOT_FOLDER_ID'));
    const folder = root.createFolder(name);
    const receipts = folder.createFolder('Receipts');
    try { receipts.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) { /* domain may block link sharing */ }

    const ss = SpreadsheetApp.create('Rovers Money - ' + name);
    DriveApp.getFileById(ss.getId()).moveTo(folder);
    buildTripSpreadsheet_(ss, {
      settings: {
        name: name, startDate: dateOrBlank_(p.startDate), endDate: dateOrBlank_(p.endDate),
        homeCurrency: home, currencies: currencies, requireApproval: p.requireApproval === false ? 'No' : 'Yes',
      },
      members: [{ name: treasurer, role: 'Treasurer' }].concat(others.map(n => ({ name: n, role: 'OT' }))),
      budget: budget,
    });

    const salt = Utilities.getUuid();
    const id = slug_(name) + '-' + Utilities.getUuid().slice(0, 4);
    const trip = {
      id: id, name: name, status: 'Active', createdAt: new Date(), sheetUrl: ss.getUrl(), sheetId: ss.getId(),
      folderId: folder.getId(), receiptsId: receipts.getId(), salt: salt,
      otHash: sha_(salt + ot), trHash: sha_(salt + tr),
    };
    appendObj_(registry_(), TRIP_COLS, trip);
    audit_(ss, 'Admin', 'Created trip', '', name);
    return { id: id, name: name, sheetUrl: ss.getUrl() };
  });
}

function getTrip(p) {
  const a = auth_(p);
  const ss = SpreadsheetApp.openById(a.trip.sheetId);
  const tz = ss.getSpreadsheetTimeZone();
  const entries = readTable_(ss.getSheetByName(TAB.LEDGER), LEDGER_COLS)
    .filter(r => r.id)
    .map(r => entryOut_(r, tz));
  const isT = a.role === 'treasurer';
  return {
    trip: {
      id: a.trip.id, name: String(a.trip.name), status: String(a.trip.status || 'Active'),
      sheetUrl: isT ? a.trip.sheetUrl : null,
      folderUrl: isT ? 'https://drive.google.com/drive/folders/' + a.trip.folderId : null,
    },
    me: { name: a.name, role: a.role },
    settings: readSettings_(ss),
    members: readMembers_(ss),
    participants: readTable_(ss.getSheetByName(TAB.PARTICIPANTS), PARTICIPANT_COLS)
      .filter(x => x.name).map(x => ({ name: String(x.name), fee: num_(x.fee), notes: String(x.notes || '') })),
    budget: readTable_(ss.getSheetByName(TAB.BUDGET), BUDGET_COLS)
      .filter(x => x.category).map(x => ({ category: String(x.category), planned: num_(x.planned), notes: String(x.notes || '') })),
    entries: entries,
    serverTime: new Date().toISOString(),
  };
}

function saveEntry(p) {
  const a = auth_(p);
  const isT = a.role === 'treasurer';
  const e = p.entry || {};
  const ss = SpreadsheetApp.openById(a.trip.sheetId);
  const settings = readSettings_(ss);
  const memberNames = readMembers_(ss).map(m => m.name);

  const type = TYPES.indexOf(e.type) >= 0 ? e.type : fail_('Choose Income, Expense or Transfer.');
  const date = dateOrBlank_(e.date) || fail_('Enter a valid date.');
  const amount = round2_(num_(e.amount));
  if (!amount) fail_('Enter an amount.');
  const currency = currencyCode_(e.currency || settings.homeCurrency);
  const home = round2_(e.home === '' || e.home == null ? (currency === settings.homeCurrency ? amount : NaN) : num_(e.home));
  if (!isFinite(home) || !home) fail_('Enter the amount in ' + settings.homeCurrency + '.');
  if (type !== 'Expense' && (amount < 0 || home < 0)) fail_('Income and transfers must be positive amounts.');
  const person = clean_(e.person, 60);
  if (!person) fail_(type === 'Transfer' ? 'Who is the transfer from?' : type === 'Income' ? 'Who received the money?' : 'Who paid?');
  if (memberNames.indexOf(person) < 0) fail_(person + ' is not on the OT list for this trip.');
  let to = '';
  if (type === 'Transfer') {
    to = clean_(e.to, 60);
    if (!to) fail_('Who is the transfer to?');
    if (memberNames.indexOf(to) < 0) fail_(to + ' is not on the OT list for this trip.');
    if (to === person) fail_('A transfer needs two different people.');
  }
  const category = type === 'Expense' ? (clean_(e.category, 60) || fail_('Pick a category.')) : (clean_(e.category, 60) || (type === 'Income' ? (e.participant ? 'Participant fees' : 'Other income') : 'Reimbursement'));
  const description = clean_(e.description, 200) || (type === 'Transfer' ? 'Reimbursement' : type === 'Income' && e.participant ? 'Trip fee' : '');
  if (!description) fail_('Add a short description.');

  return withLock_(() => {
    const sheet = ss.getSheetByName(TAB.LEDGER);
    const tz = ss.getSpreadsheetTimeZone();
    const now = new Date();
    let existing = null;
    if (e.id) {
      existing = findRowById_(sheet, LEDGER_COLS, e.id);
      if (!existing) fail_('That entry no longer exists. It may have been deleted.');
      if (!isT && (existing.loggedBy !== a.name || existing.status === 'Approved')) {
        fail_('Only the treasurer can change approved entries or entries logged by someone else.');
      }
    }
    let receipt = existing ? String(existing.receipt || '') : '';
    if (p.removeReceipt) receipt = '';
    if (p.receipt && p.receipt.data) receipt = saveReceipt_(a.trip, p.receipt, date, description);

    const needsApproval = settings.requireApproval !== 'No';
    const status = isT ? (existing ? existing.status : 'Approved') : (needsApproval ? 'Pending' : 'Approved');
    const row = {
      id: existing ? existing.id : newId_(), date: date, type: type, description: description,
      category: category, amount: amount, currency: currency, home: home, person: person, to: to,
      participant: type === 'Income' ? clean_(e.participant, 60) : '', status: status, receipt: receipt,
      notes: clean_(e.notes, 500), loggedBy: existing ? existing.loggedBy : a.name,
      loggedAt: existing ? existing.loggedAt : now, updatedAt: now,
    };
    if (existing) writeObj_(sheet, LEDGER_COLS, existing._row, row);
    else appendObj_(sheet, LEDGER_COLS, row);
    audit_(ss, a.name, existing ? 'Edited entry' : 'Added entry', row.id,
      type + ' ' + currency + ' ' + amount + ' (' + settings.homeCurrency + ' ' + home + ') ' + description);
    return { entry: entryOut_(row, tz) };
  });
}

function deleteEntry(p) {
  const a = auth_(p);
  const ss = SpreadsheetApp.openById(a.trip.sheetId);
  return withLock_(() => {
    const sheet = ss.getSheetByName(TAB.LEDGER);
    const ex = findRowById_(sheet, LEDGER_COLS, p.id);
    if (!ex) fail_('That entry no longer exists.');
    if (a.role !== 'treasurer' && (ex.loggedBy !== a.name || ex.status === 'Approved')) {
      fail_('Only the treasurer can delete approved entries or entries logged by someone else.');
    }
    sheet.deleteRow(ex._row);
    const copy = Object.assign({}, ex); delete copy._row;
    audit_(ss, a.name, 'Deleted entry', ex.id, JSON.stringify(copy));
    return { id: ex.id };
  });
}

function setStatus(p) {
  const a = auth_(p, true);
  if (STATUSES.indexOf(p.status) < 0) fail_('Unknown status.');
  const ids = [].concat(p.ids || p.id || []).map(String);
  if (!ids.length) fail_('No entries chosen.');
  const ss = SpreadsheetApp.openById(a.trip.sheetId);
  return withLock_(() => {
    const sheet = ss.getSheetByName(TAB.LEDGER);
    const rows = readTable_(sheet, LEDGER_COLS);
    const statusCol = colIndex_(LEDGER_COLS, 'status') + 1;
    const updCol = colIndex_(LEDGER_COLS, 'updatedAt') + 1;
    const now = new Date();
    let n = 0;
    rows.forEach(r => {
      if (ids.indexOf(String(r.id)) >= 0) {
        sheet.getRange(r._row, statusCol).setValue(p.status);
        sheet.getRange(r._row, updCol).setValue(now);
        n++;
      }
    });
    audit_(ss, a.name, 'Marked ' + p.status, ids.join(', '), n + ' entr' + (n === 1 ? 'y' : 'ies'));
    return { updated: n };
  });
}

function saveSettings(p) {
  const a = auth_(p, true);
  const ss = SpreadsheetApp.openById(a.trip.sheetId);
  return withLock_(() => {
    if (p.members) {
      const members = p.members.map(m => ({ name: clean_(m.name, 60), role: m.role === 'Treasurer' ? 'Treasurer' : 'OT' })).filter(m => m.name);
      if (uniq_(members.map(m => m.name)).length !== members.length) fail_('Two OT members have the same name.');
      if (members.filter(m => m.role === 'Treasurer').length !== 1) fail_('Exactly one person must be the treasurer.');
      replaceTable_(ss.getSheetByName(TAB.MEMBERS), MEMBER_COLS, members);
    }
    if (p.participants) {
      const parts = p.participants.map(x => ({ name: clean_(x.name, 60), fee: round2_(num_(x.fee)), notes: clean_(x.notes, 200) })).filter(x => x.name);
      if (uniq_(parts.map(x => x.name)).length !== parts.length) fail_('Two participants have the same name.');
      replaceTable_(ss.getSheetByName(TAB.PARTICIPANTS), PARTICIPANT_COLS, parts);
    }
    if (p.budget) {
      const budget = p.budget.map(x => ({ category: clean_(x.category, 60), planned: round2_(num_(x.planned)), notes: clean_(x.notes, 200) })).filter(x => x.category);
      if (uniq_(budget.map(x => x.category)).length !== budget.length) fail_('Two budget lines have the same category.');
      replaceTable_(ss.getSheetByName(TAB.BUDGET), BUDGET_COLS, budget);
    }
    if (p.settings) {
      const s = p.settings;
      const cur = readSettings_(ss);
      const next = {
        name: clean_(s.name, 80) || cur.name,
        startDate: s.startDate !== undefined ? dateOrBlank_(s.startDate) : cur.startDate,
        endDate: s.endDate !== undefined ? dateOrBlank_(s.endDate) : cur.endDate,
        homeCurrency: s.homeCurrency ? currencyCode_(s.homeCurrency) : cur.homeCurrency,
        currencies: s.currencies !== undefined ? clean_(s.currencies, 200) : cur.currencies,
        requireApproval: s.requireApproval === undefined ? cur.requireApproval : (s.requireApproval === 'No' || s.requireApproval === false ? 'No' : 'Yes'),
      };
      writeSettings_(ss, next);
      if (next.name !== a.trip.name) {
        writeObj_(registry_(), TRIP_COLS, a.trip._row, Object.assign({}, a.trip, { name: next.name }));
      }
    }
    audit_(ss, a.name, 'Updated trip settings', '', Object.keys(p).filter(k => k !== 'token').join(', '));
    return { saved: true };
  });
}

function changePasscodes(p) {
  const a = auth_(p, true);
  const ot = p.otPasscode ? String(p.otPasscode) : null;
  const tr = p.treasurerPasscode ? String(p.treasurerPasscode) : null;
  if (!ot && !tr) fail_('Enter a new passcode.');
  if ((ot && ot.length < 4) || (tr && tr.length < 4)) fail_('Passcodes need at least 4 characters.');
  return withLock_(() => {
    const trip = findTrip_(a.trip.id);
    const next = Object.assign({}, trip);
    if (ot) next.otHash = sha_(trip.salt + ot);
    if (tr) next.trHash = sha_(trip.salt + tr);
    if (next.otHash === next.trHash) fail_('The OT and treasurer passcodes must be different.');
    writeObj_(registry_(), TRIP_COLS, trip._row, next);
    audit_(SpreadsheetApp.openById(trip.sheetId), a.name, 'Changed passcode', '', (ot ? 'OT ' : '') + (tr ? 'Treasurer' : ''));
    return { token: makeToken_(next, 'treasurer', a.name) };
  });
}

function setTripStatus(p) {
  const a = auth_(p, true);
  const status = p.status === 'Archived' ? 'Archived' : 'Active';
  return withLock_(() => {
    writeObj_(registry_(), TRIP_COLS, a.trip._row, Object.assign({}, a.trip, { status: status }));
    return { status: status };
  });
}

/* ======================================================================
 * Spreadsheet building
 * ==================================================================== */

function buildTripSpreadsheet_(ss, cfg) {
  ss.setSpreadsheetTimeZone(Session.getScriptTimeZone() || 'Asia/Singapore');
  const first = ss.getSheets()[0];
  first.setName(TAB.SUMMARY);
  const ledger = ss.insertSheet(TAB.LEDGER);
  const members = ss.insertSheet(TAB.MEMBERS);
  const parts = ss.insertSheet(TAB.PARTICIPANTS);
  const budget = ss.insertSheet(TAB.BUDGET);
  const settings = ss.insertSheet(TAB.SETTINGS);
  const audit = ss.insertSheet(TAB.AUDIT);

  [[ledger, LEDGER_COLS], [members, MEMBER_COLS], [parts, PARTICIPANT_COLS], [budget, BUDGET_COLS], [audit, AUDIT_COLS]]
    .forEach(([sh, cols]) => header_(sh, cols.map(c => c[1])));
  header_(settings, ['Setting', 'Value']);

  replaceTable_(members, MEMBER_COLS, cfg.members);
  replaceTable_(budget, BUDGET_COLS, cfg.budget);
  writeSettings_(ss, cfg.settings);

  // Formats + dropdowns so direct edits in the sheet stay tidy.
  const maxRows = ledger.getMaxRows();
  ledger.getRange(2, colIndex_(LEDGER_COLS, 'id') + 1, maxRows - 1, 1).setNumberFormat('@');
  ledger.getRange(2, colIndex_(LEDGER_COLS, 'date') + 1, maxRows - 1, 1).setNumberFormat('yyyy-mm-dd');
  ledger.getRange(2, colIndex_(LEDGER_COLS, 'amount') + 1, maxRows - 1, 1).setNumberFormat('#,##0.00');
  ledger.getRange(2, colIndex_(LEDGER_COLS, 'home') + 1, maxRows - 1, 1).setNumberFormat('#,##0.00');
  ledger.getRange(2, colIndex_(LEDGER_COLS, 'loggedAt') + 1, maxRows - 1, 2).setNumberFormat('yyyy-mm-dd hh:mm');
  ledger.getRange(2, colIndex_(LEDGER_COLS, 'type') + 1, maxRows - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TYPES, true).build());
  ledger.getRange(2, colIndex_(LEDGER_COLS, 'status') + 1, maxRows - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build());
  members.getRange(2, 2, members.getMaxRows() - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ROLES, true).build());
  parts.getRange(2, 2, parts.getMaxRows() - 1, 1).setNumberFormat('#,##0.00');
  budget.getRange(2, 2, budget.getMaxRows() - 1, 1).setNumberFormat('#,##0.00');
  settings.setColumnWidth(1, 330); settings.setColumnWidth(2, 260);
  ledger.setColumnWidth(colIndex_(LEDGER_COLS, 'description') + 1, 260);

  buildSummary_(first);
  ss.setActiveSheet(first);
}

function buildSummary_(sh) {
  const L = "Ledger!", ok = 'Ledger!L:L,"<>Rejected"';
  sh.getRange('A1').setValue('Trip summary').setFontSize(16).setFontWeight('bold');
  sh.getRange('A2').setValue('Auto-calculated from the Ledger tab. Rejected entries are left out; entries still pending approval are included.').setFontColor('#4f6c88');
  const rows = [
    ['Total collected (income)', '=SUMIFS(' + L + 'H:H,' + L + 'C:C,"Income",' + ok + ')'],
    ['Total spent (expenses)', '=SUMIFS(' + L + 'H:H,' + L + 'C:C,"Expense",' + ok + ')'],
    ['Remaining budget', '=B4-B5'],
    ['Expected participant fees', '=SUM(Participants!B:B)'],
    ['Planned expenses', '=SUM(Budget!B:B)'],
    ['Projected surplus / (deficit)', '=B7-B8'],
    ['Entries awaiting approval', '=COUNTIF(' + L + 'L:L,"Pending")'],
  ];
  sh.getRange(4, 1, rows.length, 1).setValues(rows.map(r => [r[0]])).setFontWeight('bold');
  sh.getRange(4, 2, rows.length, 1).setFormulas(rows.map(r => [r[1]]));
  sh.getRange('B4:B9').setNumberFormat('#,##0.00');

  header_(sh, ['Member', 'Role', 'Paid for trip', 'Collected', 'Transfers in', 'Transfers out', 'Net holding', 'What it means'], 12, 1);
  const per = (type, col) => '=MAP(A13:A60,LAMBDA(n,IF(n="","",SUMIFS(' + L + 'H:H,' + L + 'C:C,"' + type + '",' + L + col + ':' + col + ',n,' + ok + '))))';
  sh.getRange('A13').setFormula('=FILTER(Members!A2:B,Members!A2:A<>"")');
  sh.getRange('C13').setFormula(per('Expense', 'I'));
  sh.getRange('D13').setFormula(per('Income', 'I'));
  sh.getRange('E13').setFormula(per('Transfer', 'J'));
  sh.getRange('F13').setFormula(per('Transfer', 'I'));
  sh.getRange('G13').setFormula('=ARRAYFORMULA(IF(A13:A60="","",D13:D60+E13:E60-C13:C60-F13:F60))');
  sh.getRange('H13').setFormula('=ARRAYFORMULA(IF(A13:A60="","",IF(B13:B60="Treasurer","Trip money held by treasurer",' +
    'IF(G13:G60<-0.005,"Treasurer owes them "&TEXT(-G13:G60,"#,##0.00"),' +
    'IF(G13:G60>0.005,"Holding trip money: "&TEXT(G13:G60,"#,##0.00"),"Settled")))))');
  sh.getRange('C13:G60').setNumberFormat('#,##0.00');

  header_(sh, ['Category', 'Planned', 'Spent', 'Left'], 12, 10);
  sh.getRange('J13').setFormula('=FILTER(Budget!A2:B,Budget!A2:A<>"")');
  sh.getRange('L13').setFormula('=MAP(J13:J60,LAMBDA(c,IF(c="","",SUMIFS(' + L + 'H:H,' + L + 'C:C,"Expense",' + L + 'E:E,c,' + ok + '))))');
  sh.getRange('M13').setFormula('=ARRAYFORMULA(IF(J13:J60="","",K13:K60-L13:L60))');
  sh.getRange('K13:M60').setNumberFormat('#,##0.00');
  sh.setColumnWidth(1, 230); sh.setColumnWidth(8, 260); sh.setColumnWidth(10, 190);
}

function header_(sh, labels, row, col) {
  row = row || 1; col = col || 1;
  sh.getRange(row, col, 1, labels.length).setValues([labels])
    .setFontWeight('bold').setBackground('#dff0fc').setFontColor('#10304f');
  if (row === 1) sh.setFrozenRows(1);
}

/* ======================================================================
 * Settings / members helpers
 * ==================================================================== */

function readSettings_(ss) {
  const sh = ss.getSheetByName(TAB.SETTINGS);
  const tz = ss.getSpreadsheetTimeZone();
  const out = { name: '', startDate: '', endDate: '', homeCurrency: 'SGD', currencies: '', requireApproval: 'Yes' };
  const last = sh.getLastRow();
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 2).getValues().forEach(([label, value]) => {
    const k = SETTING_KEYS.find(s => s[1] === label);
    if (!k) return;
    out[k[0]] = (k[0] === 'startDate' || k[0] === 'endDate') ? iso_(value, tz) : String(value === null ? '' : value);
  });
  out.homeCurrency = out.homeCurrency || 'SGD';
  out.requireApproval = out.requireApproval === 'No' ? 'No' : 'Yes';
  return out;
}

function writeSettings_(ss, s) {
  const sh = ss.getSheetByName(TAB.SETTINGS);
  const vals = SETTING_KEYS.map(([k, label]) => [label, s[k] == null ? '' : s[k]]);
  sh.getRange(2, 2, vals.length, 1).setNumberFormat('@');
  sh.getRange(2, 1, vals.length, 2).setValues(vals.map(r => [r[0], cellVal_(r[1])]));
  sh.getRange(2, 1, vals.length, 1).setFontWeight('bold');
}

function readMembers_(ss) {
  return readTable_(ss.getSheetByName(TAB.MEMBERS), MEMBER_COLS)
    .filter(m => m.name)
    .map(m => ({ name: String(m.name), role: m.role === 'Treasurer' ? 'Treasurer' : 'OT' }));
}

/* ======================================================================
 * Receipts
 * ==================================================================== */

function saveReceipt_(trip, r, date, description) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];
  const mime = String(r.mimeType || '');
  if (allowed.indexOf(mime) < 0) fail_('Receipts must be a photo or a PDF.');
  const bytes = Utilities.base64Decode(String(r.data));
  if (bytes.length > 10 * 1024 * 1024) fail_('Receipt file is too large (max 10 MB).');
  const ext = mime === 'application/pdf' ? 'pdf' : mime.split('/')[1].replace('jpeg', 'jpg');
  const name = date + ' ' + description.replace(/[\\/:*?"<>|]/g, '').slice(0, 60) + '.' + ext;
  const file = DriveApp.getFolderById(trip.receiptsId).createFile(Utilities.newBlob(bytes, mime, name));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) { /* inherit folder sharing */ }
  return file.getUrl();
}

/* ======================================================================
 * Auth
 * ==================================================================== */

function makeToken_(trip, role, name) {
  const payload = { t: String(trip.id), r: role, n: name, e: Date.now() + APP.tokenDays * 864e5, v: tokenVersion_(trip, role) };
  const body = Utilities.base64EncodeWebSafe(JSON.stringify(payload), Utilities.Charset.UTF_8);
  return body + '.' + sign_(body);
}

function auth_(p, treasurerOnly) {
  const parts = String(p.token || '').split('.');
  if (parts.length !== 2 || sign_(parts[0]) !== parts[1]) fail_('Please sign in again.', 'AUTH');
  let pl;
  try { pl = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString()); } catch (err) { fail_('Please sign in again.', 'AUTH'); }
  if (!pl || pl.e < Date.now()) fail_('Your session has expired. Please sign in again.', 'AUTH');
  const trip = findTrip_(pl.t);
  if (!trip) fail_('This trip no longer exists.', 'AUTH');
  if (tokenVersion_(trip, pl.r) !== pl.v) fail_('The passcode was changed. Please sign in again.', 'AUTH');
  if (treasurerOnly && pl.r !== 'treasurer') fail_('Only the treasurer can do this.');
  return { trip: trip, role: pl.r, name: pl.n };
}

function tokenVersion_(trip, role) {
  return String(role === 'treasurer' ? trip.trHash : trip.otHash).slice(0, 10);
}

function sign_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret_()));
}

function secret_() {
  const s = prop_('SECRET');
  if (!s) fail_('Backend not set up yet. Run Rovers Money > First-time setup in the master sheet.');
  return s;
}

function checkAdmin_(pass) {
  const th = throttle_('admin');
  if (sha_(prop_('ADMIN_SALT') + String(pass || '')) !== prop_('ADMIN_HASH')) { th.failed(); fail_('Wrong admin passcode.'); }
  th.cleared();
}

function throttle_(key) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('t:' + key) || 0);
  if (n >= 8) fail_('Too many wrong attempts. Please wait 15 minutes and try again.');
  return {
    failed: () => cache.put('t:' + key, String(n + 1), 900),
    cleared: () => cache.remove('t:' + key),
  };
}

function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
    .map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

/* ======================================================================
 * Table helpers
 * ==================================================================== */

function registry_() {
  const id = prop_('REGISTRY_ID');
  if (!id) fail_('Backend not set up yet. Run Rovers Money > First-time setup in the master sheet.');
  return SpreadsheetApp.openById(id).getSheetByName(TAB.TRIPS);
}

function findTrip_(id) {
  if (!id) return null;
  return readTable_(registry_(), TRIP_COLS).find(t => String(t.id) === String(id)) || null;
}

function readTable_(sheet, cols) {
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, cols.length).getValues()
    .map((r, i) => {
      const o = { _row: i + 2 };
      cols.forEach(([k], j) => { o[k] = r[j]; });
      return o;
    })
    .filter(o => cols.some(([k]) => o[k] !== '' && o[k] !== null && o[k] !== undefined));
}

function replaceTable_(sheet, cols, rows) {
  const last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, cols.length).clearContent();
  if (rows.length) sheet.getRange(2, 1, rows.length, cols.length).setValues(rows.map(o => cols.map(([k]) => cellVal_(o[k]))));
}

function appendObj_(sheet, cols, o) {
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, cols.length).setValues([cols.map(([k]) => cellVal_(o[k]))]);
}

function writeObj_(sheet, cols, row, o) {
  sheet.getRange(row, 1, 1, cols.length).setValues([cols.map(([k]) => cellVal_(o[k]))]);
}

function findRowById_(sheet, cols, id) {
  return readTable_(sheet, cols).find(r => String(r.id) === String(id)) || null;
}

function colIndex_(cols, key) {
  return cols.findIndex(c => c[0] === key);
}

function audit_(ss, who, action, entryId, details) {
  const sh = ss.getSheetByName(TAB.AUDIT);
  appendObj_(sh, AUDIT_COLS, { at: new Date(), who: who, action: action, entryId: entryId, details: String(details || '').slice(0, 2000) });
}

function entryOut_(r, tz) {
  return {
    id: String(r.id), date: iso_(r.date, tz), type: String(r.type), description: String(r.description || ''),
    category: String(r.category || ''), amount: num_(r.amount), currency: String(r.currency || ''),
    home: num_(r.home), person: String(r.person || ''), to: String(r.to || ''),
    participant: String(r.participant || ''), status: STATUSES.indexOf(r.status) >= 0 ? r.status : 'Pending',
    receipt: String(r.receipt || ''), notes: String(r.notes || ''), loggedBy: String(r.loggedBy || ''),
    loggedAt: r.loggedAt instanceof Date ? r.loggedAt.toISOString() : String(r.loggedAt || ''),
    updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt || ''),
  };
}

/* ======================================================================
 * Small utilities
 * ==================================================================== */

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(msg, code) {
  const err = new Error(msg);
  err.userFacing = true;
  err.code = code || null;
  throw err;
}

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('The server is busy. Please try again in a moment.');
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Strip control characters, trim and cap length. (Formula-safety happens in cellVal_.) */
function clean_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200);
}

function cellVal_(v) {
  if (v === undefined || v === null) return '';
  // Stop user text being read as a formula when written to the sheet.
  if (typeof v === 'string' && (/^[=+@]/.test(v) || (/^-/.test(v) && isNaN(Number(v))))) return "'" + v;
  return v;
}

function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? n : 0;
}

function round2_(n) { return Math.round(n * 100) / 100; }

function iso_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz || Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v == null ? '' : v);
}

function dateOrBlank_(v) {
  const s = String(v == null ? '' : v).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const d = new Date(s + 'T00:00:00Z');
  return isNaN(d.getTime()) ? '' : s;
}

function currencyCode_(v) {
  const s = String(v || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (s.length !== 3) fail_('Currency codes have 3 letters, e.g. SGD or KRW.');
  return s;
}

function uniq_(arr) { return arr.filter((x, i) => arr.indexOf(x) === i); }

function slug_(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'trip';
}

function newId_() {
  return 'E' + Date.now().toString(36).toUpperCase() + Utilities.getUuid().slice(0, 4).toUpperCase();
}

/* ======================================================================
 * Master-sheet menu (run these from the spreadsheet, not the website)
 * ==================================================================== */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Rovers Money')
    .addItem('First-time setup', 'setupBackend')
    .addItem('Change admin passcode', 'changeAdminPasscode')
    .addItem('Check setup status', 'showStatus')
    .addToUi();
}

function setupBackend() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('REGISTRY_ID')) {
    const again = ui.alert('Already set up', 'The backend is already set up. Run setup again? Existing trips are kept.', ui.ButtonSet.YES_NO);
    if (again !== ui.Button.YES) return;
  }
  const pass = askPasscode_(ui, 'Choose an admin passcode', 'Only people with this passcode can create new trips. At least 6 characters.');
  if (!pass) return;

  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  const salt = Utilities.getUuid();
  props.setProperty('ADMIN_SALT', salt);
  props.setProperty('ADMIN_HASH', sha_(salt + pass));
  props.setProperty('REGISTRY_ID', ss.getId());

  if (!props.getProperty('ROOT_FOLDER_ID')) {
    const root = DriveApp.createFolder('Rovers Trip Money');
    DriveApp.getFileById(ss.getId()).moveTo(root);
    props.setProperty('ROOT_FOLDER_ID', root.getId());
  }

  let trips = ss.getSheetByName(TAB.TRIPS);
  if (!trips) {
    trips = ss.insertSheet(TAB.TRIPS, 0);
    header_(trips, TRIP_COLS.map(c => c[1]));
    trips.hideColumns(colIndex_(TRIP_COLS, 'salt') + 1, 3);
    trips.setColumnWidth(2, 220);
    ss.getSheets().forEach(sh => {
      if (sh.getName() !== TAB.TRIPS && sh.getLastRow() === 0) ss.deleteSheet(sh);
    });
  }
  ui.alert('Setup complete',
    'Next: in the Apps Script editor choose Deploy > New deployment > Web app.\n' +
    'Execute as: Me. Who has access: Anyone.\nThen copy the Web app URL into config.js on the website.',
    ui.ButtonSet.OK);
}

function changeAdminPasscode() {
  const ui = SpreadsheetApp.getUi();
  const pass = askPasscode_(ui, 'New admin passcode', 'At least 6 characters.');
  if (!pass) return;
  const salt = Utilities.getUuid();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('ADMIN_SALT', salt);
  props.setProperty('ADMIN_HASH', sha_(salt + pass));
  ui.alert('Admin passcode changed.');
}

function showStatus() {
  const props = PropertiesService.getScriptProperties();
  const ok = !!(props.getProperty('REGISTRY_ID') && props.getProperty('SECRET') && props.getProperty('ADMIN_HASH'));
  SpreadsheetApp.getUi().alert(ok
    ? APP.name + ' v' + APP.version + ' is set up. Trips are listed in the "Trips" tab.'
    : 'Not set up yet. Run Rovers Money > First-time setup.');
}

function askPasscode_(ui, title, msg) {
  const r = ui.prompt(title, msg, ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return null;
  const pass = r.getResponseText().trim();
  if (pass.length < 6) { ui.alert('Passcode must be at least 6 characters. Nothing was changed.'); return null; }
  return pass;
}
