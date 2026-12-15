// SQLite өгөгдлийн сан (Node 22-ын суурилагдсан node:sqlite)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, '..', 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'lab.db'));
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`);

db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  full_name TEXT
);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'ААНБ',      -- 'ХЦА' (Хилийн цэргийн анги) | 'ААНБ'
  contact TEXT,
  username TEXT UNIQUE NOT NULL,
  code_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS clients_name_kind ON clients(name, kind);
CREATE TABLE IF NOT EXISTS samples (
  id INTEGER PRIMARY KEY,
  reg_no TEXT UNIQUE NOT NULL,              -- Дээжийн бүртгэлийн дугаар
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  category TEXT NOT NULL,                   -- Ундны ус, Хүнсний бүтээгдэхүүн, Арчдас ...
  name TEXT,                                -- Дээжийн нэр
  batch_no TEXT,
  received_date TEXT,                       -- YYYY-MM-DD
  month INTEGER,                            -- 1..12 (огноо байхгүй үед хэсгийн гарчгаас)
  registered_by TEXT,
  origin_country TEXT,
  production_expiry TEXT,
  model_qty TEXT,                           -- Загвар дээж
  test_qty TEXT,                            -- Шинжилгээнд авсан дээж
  analysis_type TEXT,                       -- Ердийн шинжилгээ, Удирдамжтай хяналт ...
  status TEXT NOT NULL DEFAULT 'Хүлээн авсан', -- Хүлээн авсан | Шинжилж байна | Хариу гарсан
  result_date TEXT,
  compliance TEXT,                          -- 'pass' | 'fail' | NULL
  failed_indicators TEXT,
  conclusion TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS samples_client ON samples(client_id);
CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY,
  sample_id INTEGER NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
  discipline TEXT NOT NULL,                 -- Микробиологи | Хими | Материал судлал
  indicator TEXT NOT NULL,
  value TEXT,
  unit TEXT,
  norm TEXT,                                -- Зөвшөөрөгдөх хэмжээ
  method TEXT,                              -- Стандарт / арга
  pass INTEGER                              -- 1 хангасан, 0 хангаагүй, NULL тодорхойгүй
);
CREATE INDEX IF NOT EXISTS results_sample ON results(sample_id);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE, -- яриа нь харилцагч тус бүрээр
  sender TEXT NOT NULL,                     -- 'admin' | 'client'
  admin_id INTEGER,                         -- админ илгээсэн бол аль админ
  sample_id INTEGER REFERENCES samples(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  read_at TEXT,                             -- хүлээн авагч уншсан огноо
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS messages_client ON messages(client_id, id);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  role TEXT NOT NULL,                       -- admin | client
  subject_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
`);

// ---- Схемийн шинэчлэл (хуучин өгөгдлийн санд багана нэмэх) ----
function addColumn(table, column, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
}
addColumn('clients', 'email', 'TEXT');
addColumn('clients', 'notify_email', 'INTEGER NOT NULL DEFAULT 1');
addColumn('admins', 'email', 'TEXT');
addColumn('admins', 'notify_email', 'INTEGER NOT NULL DEFAULT 1');
addColumn('clients', 'code_enc', 'TEXT');
addColumn('samples', 'result_notified_at', 'TEXT');
addColumn('samples', 'result_test_notified_at', 'TEXT'); // туршилтын горимд илгээсэн (жинхэнэ горимд нөлөөлөхгүй) // харилцагчид "хариу гарлаа" имэйл очсон огноо // админ дахин татаж авахад зориулсан шифрлэсэн код
// Сорилтын дүнгийн хуудсанд шаардлагатай талбарууд
addColumn('samples', 'analyst_code', 'TEXT');      // Шинжээчийн код (жишээ: "01, 02")
addColumn('samples', 'test_start_date', 'TEXT');   // Шинжилгээ эхэлсэн огноо
addColumn('samples', 'test_end_date', 'TEXT');     // Шинжилгээ дууссан огноо

// ---- Ерөнхий тохиргоо (бланк, гарын үсэг зурагчид г.м.) ----
db.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
export function getSetting(key, fallback = null) {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!r) return fallback;
  try {
    return JSON.parse(r.value);
  } catch {
    return fallback;
  }
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
}
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---- Харилцагчийн кодыг шифрлэх (AES-256-GCM) ----
// Нэвтрэлтийг hash (code_hash)-аар шалгана; code_enc нь зөвхөн админы "Нэвтрэх мэдээлэл татах"-д.
// Түлхүүр: CODE_ENC_KEY (64 hex) эсвэл data/secret.key (анх автоматаар үүснэ, 600 эрхтэй).
function loadEncKey() {
  if (process.env.CODE_ENC_KEY && /^[0-9a-f]{64}$/i.test(process.env.CODE_ENC_KEY)) return Buffer.from(process.env.CODE_ENC_KEY, 'hex');
  const file = path.join(DATA_DIR, 'secret.key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex');
}
const ENC_KEY = loadEncKey();
export function encryptCode(code) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', ENC_KEY, iv);
  const data = Buffer.concat([c.update(String(code), 'utf8'), c.final()]);
  return `${iv.toString('hex')}:${c.getAuthTag().toString('hex')}:${data.toString('hex')}`;
}
export function decryptCode(stored) {
  if (!stored) return null;
  try {
    const [iv, tag, data] = stored.split(':').map((h) => Buffer.from(h, 'hex'));
    const d = crypto.createDecipheriv('aes-256-gcm', ENC_KEY, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
/** Харилцагчийн кодыг тохируулах (hash + шифрлэсэн хуулбар) */
export function setClientCode(clientId, code) {
  db.prepare('UPDATE clients SET code_hash = ?, code_enc = ? WHERE id = ?').run(hashCode(code), encryptCode(code), clientId);
}

// ---- Нууц үг / код хэшлэх ----
// Админы нууц үг: N=16384. Санамсаргүй 8 тэмдэгттэй харилцагчийн код (~40 бит энтропи) + нэвтрэх
// оролдлогын хязгаартай тул N=2048 хангалттай — олон зуун харилцагч импортлоход хурдан.
export function hashSecret(secret, cost = 16384) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(secret), salt, 32, { N: cost });
  return `${cost}:${salt.toString('hex')}:${key.toString('hex')}`;
}
export const hashCode = (code) => hashSecret(code, 2048);
export function verifySecret(secret, stored) {
  if (!stored) return false;
  const parts = stored.split(':');
  const [cost, saltHex, keyHex] = parts.length === 3 ? [Number(parts[0]), parts[1], parts[2]] : [16384, ...parts];
  const key = crypto.scryptSync(String(secret), Buffer.from(saltHex, 'hex'), 32, { N: cost });
  return crypto.timingSafeEqual(key, Buffer.from(keyHex, 'hex'));
}

// Андуурагдахгүй тэмдэгтүүдээс бүрдсэн 8 оронтой нэвтрэх код
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function generateCode(len = 8) {
  let out = '';
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return out;
}

export function nextUsername() {
  const row = db.prepare(`SELECT MAX(id) AS m FROM clients`).get();
  let n = (row.m || 0) + 1;
  while (db.prepare(`SELECT 1 FROM clients WHERE username = ?`).get(`lab${String(n).padStart(4, '0')}`)) n++;
  return `lab${String(n).padStart(4, '0')}`;
}

/** Харилцагч үүсгэх, эсвэл нэрээр олох. Шинээр үүссэн бол нэвтрэх кодыг буцаана. */
export function upsertClient({ name, kind = 'ААНБ', contact = null }) {
  const clean = String(name).replace(/\s+/g, ' ').trim();
  const existing = db.prepare(`SELECT * FROM clients WHERE name = ? AND kind = ?`).get(clean, kind);
  if (existing) {
    if (contact && !existing.contact) db.prepare(`UPDATE clients SET contact = ? WHERE id = ?`).run(contact, existing.id);
    return { client: existing, code: null };
  }
  const code = generateCode();
  const username = nextUsername();
  const info = db
    .prepare(`INSERT INTO clients (name, kind, contact, username, code_hash, code_enc) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(clean, kind, contact, username, hashCode(code), encryptCode(code));
  const client = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(info.lastInsertRowid);
  return { client, code };
}

/** Анхны админ үүсгэх. ADMIN_USER / ADMIN_PASSWORD орчны хувьсагчаас, эсвэл санамсаргүй нууц үг. */
export function ensureAdmin() {
  const count = db.prepare(`SELECT COUNT(*) AS c FROM admins`).get().c;
  if (count > 0) return null;
  const username = process.env.ADMIN_USER || 'admin';
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (process.env.NODE_ENV === 'production' && !configuredPassword) {
    throw new Error('ADMIN_PASSWORD is required to initialize the first administrator in production.');
  }
  const password = configuredPassword || generateCode(10);
  db.prepare(`INSERT INTO admins (username, pass_hash, full_name) VALUES (?, ?, ?)`).run(
    username,
    hashSecret(password),
    'Лабораторийн админ'
  );
  return { username, password, generated: !configuredPassword };
}

export function transaction(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
