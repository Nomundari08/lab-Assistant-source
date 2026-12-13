// "Дээж бүртгэл" Excel файлыг өгөгдлийн сан руу импортлох
import * as XLSX from 'xlsx';
import fs from 'node:fs';
import path from 'node:path';
import { db, upsertClient, transaction, DATA_DIR } from './db.js';

const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const lower = (v) => norm(v).toLowerCase();

function titleCase(s) {
  const t = lower(s);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** 2026.01.14 / 2026-1-14 / 1/14/26 гэх мэтийг YYYY-MM-DD болгох */
export function parseDate(v) {
  const s = norm(v);
  if (!s) return null;
  let m = s.match(/^(\d{4})[.\-/ ](\d{1,2})[.\-/ ](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); // Excel-ийн M/D/YY формат
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  return null;
}

/** "+", "-", "хангасан", "хангаагүй" (латин үсэг холилдсон ч) → 'pass' | 'fail' | null */
export function normalizeCompliance(v) {
  const latin = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', h: 'н', t: 'т', b: 'в' };
  const s = lower(v).replace(/[a-z]/g, (ch) => latin[ch] || ch);
  if (!s) return null;
  if (s.startsWith('-') || /гүй|хангаагүй/.test(s)) return 'fail';
  if (s.startsWith('+') || /хангасан/.test(s)) return 'pass';
  return null;
}

const ANALYSIS_KEYS = [
  ['ердийн', 'Ердийн шинжилгээ'],
  ['удирдамжтай', 'Удирдамжтай хяналт'],
  ['хордлого', 'Хордлого'],
  ['гомдол', 'Гомдол'],
  ['албан хүсэлт', 'Албан хүсэлт'],
  ['гэрээт', 'Гэрээт'],
  ['хадгалагдах', 'Давтан шинжилгээ (хадгалагдах дээж)'],
  ['байцаагч', 'Давтан шинжилгээ (байцаагч)'],
];

function mapColumns(header) {
  const h = header.map(lower);
  const find = (...keys) => h.findIndex((c) => keys.every((k) => c.includes(k)));
  const cols = {
    client: 1,
    contact: find('регистр'),
    email: h.findIndex((c) => /мейл|имэйл|e-?mail/.test(c)),
    name: find('дээжийн нэр'),
    regNo: find('бүртгэлийн дугаар'),
    batch: find('цувралын'),
    received: find('хүлээн авсан'),
    registeredBy: find('хөтөлсөн'),
    origin: find('үйлдвэрлэсэн улс'),
    production: find('үйлдвэрлэсэн он'),
    qty: find('дээжийн хэмжээ'),
    indicators: find('үзүүлэлтийн тоо'),
    resultDate: find('хариу олгосон'),
    compliance: find('стандарт шаардлага'),
    failed: find('хангаагүй үзүүлэлт'),
    analysis: ANALYSIS_KEYS.map(([k, label]) => [h.findIndex((c) => c.startsWith(k)), label]).filter(([i]) => i >= 0),
  };
  return cols;
}

/**
 * Нэг хуудасны мөрүүдийг (2 хэмжээст массив) боловсруулна.
 * sync=false: зөвхөн шинэ дээж нэмнэ (Excel импорт).
 * sync=true: шинэ дээж нэмэхээс гадна байгаа дээжийн хариу (огноо, стандарт, хангаагүй үзүүлэлт) болон
 *            харилцагчийн имэйлийг шинэчилнэ (Google Sheet синк). Хариутай мөрүүдийн дээжийн id-г буцаана.
 */
export function processSheetRows(sheetName, rows, { seen = new Set(), summary, sync = false }) {
  const headerIdx = rows.findIndex((r) => lower(r[0]) === 'д/д');
  if (headerIdx < 0) return null;
  const cols = mapColumns(rows[headerIdx]);
  if (cols.regNo < 0 || cols.name < 0) return null;
  const kind = /^хца/i.test(sheetName.trim()) ? 'ХЦА' : 'ААНБ';

  let category = 'Бусад';
  let month = null;
  let lastClient = null;
  let lastEmail = null;
  let added = 0;
  const resultSampleIds = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const first = norm(r[0]);
    const restEmpty = r.slice(1, 30).every((c) => !norm(c));

    // Хэсгийн гарчиг: "УНДНЫ УС", "02 ДУГААР САР" ...
    if (first && restEmpty && !/^\d+$/.test(first)) {
      const mm = first.match(/^(\d{1,2})\s*(-?р|дугаар|дүгээр)?\s*сар/i);
      if (mm) month = Number(mm[1]);
      else if (!/бүртгэл|^\//i.test(first)) {
        category = titleCase(first);
        month = null;
        lastClient = null;
        lastEmail = null;
      }
      continue;
    }
    if (!/^\d+$/.test(first)) continue;

    const ownName = norm(r[cols.client]);
    if (ownName && ownName !== lastClient) lastEmail = null; // шинэ байгууллага
    const clientName = ownName || lastClient || 'Тодорхойгүй харилцагч';
    lastClient = clientName;
    const contact = cols.contact >= 0 ? norm(r[cols.contact]) || null : null;
    const rowEmail = cols.email >= 0 ? norm(r[cols.email]).toLowerCase() || null : null;
    if (rowEmail) lastEmail = rowEmail;
    const email = rowEmail || lastEmail; // хоосон бол дээрх (тухайн байгууллагын) имэйл

    let regNo = norm(r[cols.regNo]) || `${sheetName.trim()}-${i + 1}`;
    if (seen.has(regNo)) {
      let k = 2;
      while (seen.has(`${regNo} (${k})`)) k++;
      regNo = `${regNo} (${k})`;
    }
    seen.add(regNo);

    const resultDate = cols.resultDate >= 0 ? parseDate(r[cols.resultDate]) : null;
    const compliance = cols.compliance >= 0 ? normalizeCompliance(r[cols.compliance]) : null;
    const failed = cols.failed >= 0 ? norm(r[cols.failed]) || null : null;
    const hasResult = Boolean(resultDate || compliance);

    const existing = db.prepare(`SELECT s.id, s.client_id, s.status, s.result_date, s.compliance, s.failed_indicators FROM samples s WHERE reg_no = ?`).get(regNo);
    if (existing) {
      summary.skipped++;
      if (!sync) continue;
      if (email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))
        db.prepare('UPDATE clients SET email = ? WHERE id = ? AND (email IS NULL OR email != ?)').run(email, existing.client_id, email);
      if (hasResult) {
        if (existing.status !== 'Хариу гарсан' || existing.result_date !== resultDate || existing.compliance !== compliance || existing.failed_indicators !== failed) {
          db.prepare("UPDATE samples SET status = 'Хариу гарсан', result_date = COALESCE(?, result_date, date('now','localtime')), compliance = ?, failed_indicators = ? WHERE id = ?").run(
            resultDate, compliance, failed, existing.id
          );
          summary.updated = (summary.updated || 0) + 1;
        }
        resultSampleIds.push(existing.id);
      }
      continue;
    }

    const { client, code } = upsertClient({ name: clientName, kind, contact });
    if (code) summary.credentials.push({ name: client.name, kind, username: client.username, code });
    if (email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) && !client.email) db.prepare('UPDATE clients SET email = ? WHERE id = ?').run(email, client.id);

    const received = cols.received >= 0 ? parseDate(r[cols.received]) : null;
    const analysisType = cols.analysis.filter(([idx]) => norm(r[idx])).map(([, label]) => label).join(', ') || null;
    const status = hasResult ? 'Хариу гарсан' : 'Хүлээн авсан';

    const info = db.prepare(
      `INSERT INTO samples (reg_no, client_id, category, name, batch_no, received_date, month, registered_by,
         origin_country, production_expiry, model_qty, test_qty, analysis_type, status, result_date, compliance, failed_indicators)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      regNo,
      client.id,
      category,
      norm(r[cols.name]) || category,
      cols.batch >= 0 ? norm(r[cols.batch]) || null : null,
      received,
      received ? Number(received.slice(5, 7)) : month,
      cols.registeredBy >= 0 ? norm(r[cols.registeredBy]) || null : null,
      cols.origin >= 0 ? norm(r[cols.origin]) || null : null,
      cols.production >= 0 ? norm(r[cols.production]) || null : null,
      cols.qty >= 0 ? norm(r[cols.qty]) || null : null,
      cols.qty >= 0 ? norm(r[cols.qty + 1]) || null : null,
      analysisType,
      status,
      resultDate,
      compliance,
      failed
    );
    added++;
    if (hasResult) resultSampleIds.push(info.lastInsertRowid);
  }
  summary.added += added;
  summary.sheets.push({ sheet: sheetName.trim(), kind, added });
  return { resultSampleIds };
}

/** Excel буфер уншиж, мөрүүдийг импортлох. Шинээр үүссэн харилцагчдын нэвтрэх кодыг буцаана. */
export function importWorkbook(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const summary = { added: 0, skipped: 0, sheets: [], credentials: [] };
  const seen = new Set();
  transaction(() => {
    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      if (!ws['!ref']) continue;
      // Зарим хуудасны муж XFD (16384 багана) хүртэл тархсан байдаг — эхний 40 баганаар хязгаарлана
      const range = XLSX.utils.decode_range(ws['!ref']);
      range.e.c = Math.min(range.e.c, 39);
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', range });
      processSheetRows(sheetName, rows, { seen, summary });
    }
  });
  return summary;
}

/** Шинэ харилцагчдын нэвтрэх кодыг CSV файлд хадгалах (админд тараахад) */
export function writeCredentialsCsv(credentials) {
  if (!credentials.length) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = path.join(DATA_DIR, `credentials-${stamp}.csv`);
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = ['Харилцагч,Төрөл,Нэвтрэх нэр,Код', ...credentials.map((c) => [c.name, c.kind, c.username, c.code].map(q).join(','))];
  fs.writeFileSync(file, '﻿' + lines.join('\n'), { mode: 0o600 });
  return file;
}
