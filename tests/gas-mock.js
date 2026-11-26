// Minimal in-memory stand-ins for the Google Apps Script services Code.gs uses,
// so the backend can be exercised in Node. Not a full emulator: formulas are
// stored, not evaluated.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TZ = 'Asia/Singapore';
let uid = 0;
const nextId = (p) => p + (++uid).toString(36).padStart(6, '0');
const toSigned = (buf) => Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
const toBuf = (v) => Buffer.from(Array.isArray(v) ? v.map((b) => (b + 256) % 256) : String(v), 'utf8');

function sheetValue(v, fmt) {
  if (typeof v === 'string') {
    if (v.startsWith("'")) return v.slice(1);
    if (fmt !== '@' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00+08:00');
    if (fmt !== '@' && v !== '' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  }
  return v;
}

class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) row.push(this.sheet._get(this.r + i, this.c + j));
      out.push(row);
    }
    return out;
  }
  setValues(vals) {
    if (vals.length !== this.nr || vals.some((r) => r.length !== this.nc)) {
      throw new Error(`setValues dims ${vals.length}x${vals[0] && vals[0].length} != ${this.nr}x${this.nc}`);
    }
    vals.forEach((row, i) => row.forEach((v, j) => this.sheet._set(this.r + i, this.c + j, v)));
    return this;
  }
  setValue(v) { this.sheet._set(this.r, this.c, v); return this; }
  setFormula(f) { this.sheet.formulas[`${this.r},${this.c}`] = f; return this; }
  setFormulas(fs2) { fs2.forEach((row, i) => row.forEach((f, j) => { this.sheet.formulas[`${this.r + i},${this.c + j}`] = f; })); return this; }
  setNumberFormat(f) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sheet.fmt[`${this.c + j}`] = f; return this; }
  clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sheet._set(this.r + i, this.c + j, ''); return this; }
  setFontWeight() { return this; } setFontSize() { return this; } setFontColor() { return this; }
  setBackground() { return this; } setDataValidation() { return this; }
}

class Sheet {
  constructor(name) { this.name = name; this.rows = []; this.formulas = {}; this.fmt = {}; }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  _get(r, c) { const row = this.rows[r - 1]; return row && row[c - 1] !== undefined ? row[c - 1] : ''; }
  _set(r, c, v) {
    while (this.rows.length < r) this.rows.push([]);
    this.rows[r - 1][c - 1] = sheetValue(v, this.fmt[`${c}`]);
  }
  getLastRow() {
    for (let i = this.rows.length; i > 0; i--) if ((this.rows[i - 1] || []).some((v) => v !== '' && v !== undefined)) return i;
    return 0;
  }
  getMaxRows() { return 1000; }
  getRange(a, b, c, d) {
    if (typeof a === 'string') {
      const m = a.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
      if (!m) throw new Error('A1 not supported in mock: ' + a);
      const col = (s) => s.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
      const r1 = +m[2], c1 = col(m[1]);
      const r2 = m[4] ? +m[4] : r1, c2 = m[3] ? col(m[3]) : c1;
      return new Range(this, r1, c1, r2 - r1 + 1, c2 - c1 + 1);
    }
    if (a < 1 || b < 1 || (c !== undefined && c < 1)) throw new Error(`Bad range ${a},${b},${c},${d}`);
    return new Range(this, a, b, c || 1, d || 1);
  }
  deleteRow(r) { this.rows.splice(r - 1, 1); }
  setFrozenRows() {} setColumnWidth() {} hideColumns() {}
}

class Spreadsheet {
  constructor(name) { this.id = nextId('ss'); this.name = name; this.sheets = [new Sheet('Sheet1')]; this.tz = 'America/New_York'; }
  getId() { return this.id; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
  getSheets() { return this.sheets; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  insertSheet(n, idx) { const s = new Sheet(n); if (idx === 0) this.sheets.unshift(s); else this.sheets.push(s); return s; }
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
  setActiveSheet() {}
  getSpreadsheetTimeZone() { return this.tz; }
  setSpreadsheetTimeZone(tz) { this.tz = tz; }
}

function makeEnv() {
  const store = { spreadsheets: {}, folders: {}, files: {}, props: {}, cache: {}, active: null };
  const mkFolder = (name, parent) => {
    const f = {
      id: nextId('fo'), name, parent, sharing: null, children: [],
      getId() { return this.id; },
      createFolder(n) { const c = mkFolder(n, this.id); this.children.push(c.id); return c; },
      createFile(blob) {
        const file = mkFile(blob.name, blob.bytes, blob.mime);
        file.parent = this.id; return file;
      },
      setSharing(a, p) { this.sharing = [a, p]; },
    };
    store.folders[f.id] = f; return f;
  };
  const mkFile = (name, bytes, mime) => {
    const f = {
      id: nextId('fi'), name, bytes, mime,
      getId() { return this.id; }, getUrl() { return 'https://drive.google.com/file/d/' + this.id; },
      moveTo(folder) { this.parent = folder.id; return this; }, setSharing() {},
    };
    store.files[f.id] = f; return f;
  };

  const SpreadsheetApp = {
    create(name) {
      const ss = new Spreadsheet(name);
      store.spreadsheets[ss.id] = ss;
      store.files[ss.id] = { id: ss.id, moveTo(f) { this.parent = f.id; return this; } };
      return ss;
    },
    openById(id) { const ss = store.spreadsheets[id]; if (!ss) throw new Error('No spreadsheet ' + id); return ss; },
    getActiveSpreadsheet() { return store.active; },
    newDataValidation() { const b = { requireValueInList() { return b; }, build() { return {}; } }; return b; },
    getUi() { return store.ui; },
  };
  const DriveApp = {
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' },
    createFolder(n) { return mkFolder(n, null); },
    getFolderById(id) { const f = store.folders[id]; if (!f) throw new Error('No folder ' + id); return f; },
    getFileById(id) { const f = store.files[id]; if (!f) throw new Error('No file ' + id); return f; },
  };
  const Utilities = {
    Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' },
    getUuid: () => crypto.randomUUID(),
    computeDigest: (alg, s) => toSigned(crypto.createHash('sha256').update(toBuf(s)).digest()),
    computeHmacSha256Signature: (v, k) => toSigned(crypto.createHmac('sha256', toBuf(k)).update(toBuf(v)).digest()),
    base64EncodeWebSafe: (d) => toBuf(d).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64DecodeWebSafe: (s) => toSigned(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
    base64Decode: (s) => toSigned(Buffer.from(s, 'base64')),
    newBlob: (bytes, mime, name) => ({ bytes, mime, name, getDataAsString: () => toBuf(bytes).toString('utf8') }),
    formatDate: (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
  };
  const PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => store.props[k] ?? null, setProperty: (k, v) => { store.props[k] = String(v); } }) };
  const CacheService = { getScriptCache: () => ({ get: (k) => store.cache[k] ?? null, put: (k, v) => { store.cache[k] = v; }, remove: (k) => { delete store.cache[k]; } }) };
  const LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) };
  const Session = { getScriptTimeZone: () => TZ };
  const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) };

  const ctx = vm.createContext({ SpreadsheetApp, DriveApp, Utilities, PropertiesService, CacheService, LockService, Session, ContentService, console, Date, JSON, Math });
  const code = fs.readFileSync(path.join(__dirname, '..', 'backend', 'Code.gs'), 'utf8');
  vm.runInContext(code + '\n;globalThis.__api = { doPost, doGet, setupBackend, ACTIONS };', ctx);

  // Fake master sheet + UI so setupBackend() can run as if from the menu.
  store.active = SpreadsheetApp.create('Rovers Trip Money');
  return { api: ctx.__api, store, SpreadsheetApp };
}

module.exports = { makeEnv };
