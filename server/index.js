import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { getSetting, setSetting, UPLOAD_DIR } from './db.js';
import { db, ensureAdmin, verifySecret, hashSecret, generateCode, upsertClient, transaction, decryptCode, encryptCode, setClientCode, DATA_DIR } from './db.js';
import { importWorkbook, writeCredentialsCsv, parseDate, processSheetRows } from './import.js';
import { streamAdvice, aiConfigured } from './ai.js';
import { initStandards, searchStandards, catalogInfo } from './standards.js';
import { computeReport, availableYears, reportToXlsx, reportToPdf, reportToPptx } from './reports.js';
import { writeResultPdf, reportSettings, DEFAULT_REPORT_SETTINGS, IMAGE_KEYS, imagePath } from './report.js';
import { mailConfigured, sendMessageNotification, sendResultNotification, isValidEmail, APP_URL } from './mailer.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const PORT = Number(process.env.PORT || 3000);
const SESSION_HOURS = 12;

export const STATUSES = ['Хүлээн авсан', 'Шинжилж байна', 'Хариу гарсан'];
export const DISCIPLINES = ['Микробиологи', 'Хими', 'Материал судлал'];
const ANALYSIS_TYPES = ['Ердийн шинжилгээ', 'Удирдамжтай хяналт', 'Хордлого', 'Гомдол', 'Албан хүсэлт', 'Гэрээт', 'Давтан шинжилгээ'];

// ---------- Эхлүүлэх ----------
const admin = ensureAdmin();
if (admin) {
  console.log('\n==============================================');
  console.log(' Админ эрх үүслээ');
  console.log(`   Нэвтрэх нэр: ${admin.username}`);
  if (admin.generated) {
    console.log(`   Нууц үг:     ${admin.password}`);
    console.log('   (Энэ нууц үгийг хадгалаад, нэвтэрсний дараа солино уу)');
  } else {
    console.log('   Нууц үгийг ADMIN_PASSWORD тохиргооноос авсан (логт хэвлээгүй).');
  }
  console.log('==============================================\n');
}
if (db.prepare('SELECT COUNT(*) c FROM samples').get().c === 0) {
  const xlsx = fs.readdirSync(ROOT).find((f) => /\.xlsx$/i.test(f) && /бүртгэл/i.test(f.normalize('NFC')));
  if (xlsx) {
    const summary = importWorkbook(fs.readFileSync(path.join(ROOT, xlsx)));
    const csv = writeCredentialsCsv(summary.credentials);
    console.log(`"${xlsx}" файлаас ${summary.added} дээж импортлов.`);
    if (csv) console.log(`Харилцагчдын нэвтрэх кодууд: ${csv}`);
  }
}

const app = express();
app.disable('x-powered-by');
// Reverse proxy (Caddy)-ийн ард: жинхэнэ IP-г X-Forwarded-For-оос авна (нэвтрэх оролдлогын хязгаар IP тутамд зөв ажиллана)
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

// ---------- Session ----------
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function auth(req, _res, next) {
  const token = parseCookies(req).sid;
  if (token) {
    const s = db.prepare('SELECT * FROM sessions WHERE token = ? AND expires_at > ?').get(token, Date.now());
    if (s) req.session = s;
  }
  next();
}
const needLogin = (req, res, next) => (req.session ? next() : res.status(401).json({ error: 'Нэвтрэх шаардлагатай' }));
const needAdmin = (req, res, next) =>
  req.session?.role === 'admin' ? next() : res.status(403).json({ error: 'Зөвхөн админд зөвшөөрөгдөнө' });

// Нэвтрэх оролдлогын хязгаар: IP тутамд 15 минутад 10 буруу оролдлого
const failures = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const list = (failures.get(ip) || []).filter((t) => now - t < 15 * 60_000);
  failures.set(ip, list);
  return list.length >= 10;
}

app.use('/api', auth);
app.use('/api', (req, res, next) => {
  // Энгийн CSRF хамгаалалт: өөрчлөх хүсэлтүүд зөвхөн JSON эсвэл файл илгээх fetch-ээр ирнэ
  // /api/n8n/* нь cookie биш X-Lab-Secret нууц толгойгоор баталгаажина (n8n энэ толгойг илгээхгүй)
  if (req.method !== 'GET' && !req.path.startsWith('/n8n/') && !req.headers['x-requested-with']) return res.status(400).json({ error: 'Буруу хүсэлт' });
  next();
});

const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.post('/api/login', express.json(), (req, res) => {
  const ip = req.ip;
  if (tooManyAttempts(ip)) return res.status(429).json({ error: 'Олон удаа буруу оролдлоо. 15 минутын дараа дахин оролдоно уу.' });
  const { role, username, code } = req.body || {};
  const uname = String(username || '').trim().toLowerCase();
  let subject = null;
  if (role === 'admin') {
    const a = db.prepare('SELECT * FROM admins WHERE lower(username) = ?').get(uname);
    if (a && verifySecret(String(code || ''), a.pass_hash)) subject = a.id;
  } else {
    const c = db.prepare('SELECT * FROM clients WHERE lower(username) = ?').get(uname);
    if (c && verifySecret(String(code || '').trim().toUpperCase(), c.code_hash)) subject = c.id;
  }
  if (!subject) {
    failures.get(ip).push(Date.now());
    return res.status(401).json({ error: 'Нэвтрэх нэр эсвэл код буруу байна.' });
  }
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(token, role === 'admin' ? 'admin' : 'client', subject, Date.now() + SESSION_HOURS * 3600_000);
  res.setHeader(
    'Set-Cookie',
    `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS * 3600}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
  );
  res.json(me(role === 'admin' ? 'admin' : 'client', subject));
});

app.post('/api/logout', (req, res) => {
  if (req.session) db.prepare('DELETE FROM sessions WHERE token = ?').run(req.session.token);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

function me(role, id) {
  if (role === 'admin') {
    const a = db.prepare('SELECT username, full_name FROM admins WHERE id = ?').get(id);
    return { role, name: a.full_name || a.username, username: a.username, ai: aiConfigured(), chatbot: chatbotConfigured() };
  }
  const c = db.prepare('SELECT id, name, kind, username FROM clients WHERE id = ?').get(id);
  return { role, name: c.name, kind: c.kind, username: c.username, clientId: c.id, ai: aiConfigured(), chatbot: chatbotConfigured() };
}
app.get('/api/me', needLogin, (req, res) => res.json(me(req.session.role, req.session.subject_id)));

app.post('/api/admin/password', needAdmin, express.json(), (req, res) => {
  const { current, next: nw } = req.body || {};
  const a = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.session.subject_id);
  if (!verifySecret(String(current || ''), a.pass_hash)) return res.status(400).json({ error: 'Одоогийн нууц үг буруу.' });
  if (String(nw || '').length < 8) return res.status(400).json({ error: 'Шинэ нууц үг дор хаяж 8 тэмдэгт байна.' });
  db.prepare('UPDATE admins SET pass_hash = ? WHERE id = ?').run(hashSecret(nw), a.id);
  res.json({ ok: true });
});

// ---------- Дээж ----------
const SAMPLE_SELECT = `SELECT s.*, c.name AS client_name, c.kind AS client_kind, c.username AS client_username,
  (SELECT COUNT(*) FROM results r WHERE r.sample_id = s.id) AS result_count
  FROM samples s JOIN clients c ON c.id = s.client_id`;

function scopeWhere(req) {
  const where = [];
  const params = [];
  if (req.session.role === 'client') {
    where.push('s.client_id = ?');
    params.push(req.session.subject_id);
  }
  return { where, params };
}

function sanitizeForClient(sample) {
  if (sample.status === 'Хариу гарсан') return sample;
  return { ...sample, compliance: null, failed_indicators: null, conclusion: null, result_date: null };
}

app.get('/api/meta', needLogin, (_req, res) => {
  const categories = db.prepare('SELECT DISTINCT category FROM samples ORDER BY category').all().map((r) => r.category);
  res.json({ statuses: STATUSES, disciplines: DISCIPLINES, analysisTypes: ANALYSIS_TYPES, categories });
});

app.get('/api/samples', needLogin, (req, res) => {
  const { where, params } = scopeWhere(req);
  const { q, category, status, compliance, month, clientId } = req.query;
  if (q) {
    where.push('(s.reg_no LIKE ? OR s.name LIKE ? OR c.name LIKE ? OR c.username LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (category) (where.push('s.category = ?'), params.push(category));
  if (status) (where.push('s.status = ?'), params.push(status));
  if (compliance === 'none') where.push('s.compliance IS NULL');
  else if (compliance) (where.push('s.compliance = ?'), params.push(compliance));
  if (month) (where.push('s.month = ?'), params.push(Number(month)));
  if (clientId && req.session.role === 'admin') (where.push('s.client_id = ?'), params.push(Number(clientId)));
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const total = db.prepare(`SELECT COUNT(*) c FROM samples s JOIN clients c ON c.id = s.client_id ${w}`).get(...params).c;
  let rows = db
    .prepare(`${SAMPLE_SELECT} ${w} ORDER BY COALESCE(s.received_date, printf('2026-%02d-00', s.month)) DESC, s.id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);
  if (req.session.role === 'client') rows = rows.map(sanitizeForClient);
  res.json({ total, page, limit, rows });
});

function loadSample(req, id) {
  const { where, params } = scopeWhere(req);
  where.push('s.id = ?');
  params.push(Number(id));
  const sample = db.prepare(`${SAMPLE_SELECT} WHERE ${where.join(' AND ')}`).get(...params);
  if (!sample) return null;
  const released = req.session.role === 'admin' || sample.status === 'Хариу гарсан';
  const results = released ? db.prepare('SELECT * FROM results WHERE sample_id = ? ORDER BY discipline, id').all(sample.id) : [];
  return { sample: req.session.role === 'client' ? sanitizeForClient(sample) : sample, results, released };
}

// ---------- Шинжилгээний тайлан (жил / улирал / сар) ----------
const reportParams = (q) => ({ type: ['year', 'quarter', 'month'].includes(q.type) ? q.type : 'year', year: Number(q.year) || undefined, q: Number(q.q) || undefined, m: Number(q.m) || undefined });
app.get('/api/reports/years', needAdmin, (_req, res) => {
  const ys = availableYears();
  res.json({ years: ys.length ? ys : [new Date().getFullYear()] });
});
app.get('/api/reports/summary', needAdmin, (req, res) => {
  const R = computeReport(reportParams(req.query));
  delete R.samples; // вэб харагдацад бүх дээжийн жагсаалт хэрэггүй
  res.json(R);
});
app.get('/api/reports/export.:fmt', needAdmin, asyncH(async (req, res) => {
  const fmt = req.params.fmt;
  if (!['xlsx', 'pdf', 'pptx'].includes(fmt)) return res.status(400).json({ error: 'Буруу формат' });
  const R = computeReport(reportParams(req.query));
  const types = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
  res.setHeader('Content-Type', types[fmt]);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `attachment; filename="tailan-${R.period.short}.${fmt}"; filename*=UTF-8''${encodeURIComponent(`Шинжилгээний тайлан ${R.period.label}.${fmt}`)}`);
  if (fmt === 'xlsx') return res.send(reportToXlsx(R));
  if (fmt === 'pptx') return res.send(await reportToPptx(R));
  reportToPdf(R, res);
}));

// ---------- Бланкны тохиргоо (сорилтын дүнгийн хуудас) ----------
const strList = (v, max = 12, len = 200) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((x) => String(x).trim().slice(0, len)).filter(Boolean).slice(0, max);
app.get('/api/settings/report', needAdmin, (_req, res) => {
  const images = Object.fromEntries(IMAGE_KEYS.map((k) => { const p = imagePath(k); return [k, { present: Boolean(p), uploaded: Boolean(p && p.startsWith(UPLOAD_DIR)) }]; }));
  res.json({ settings: reportSettings(), defaults: DEFAULT_REPORT_SETTINGS, images });
});
app.put('/api/settings/report', needAdmin, express.json({ limit: '100kb' }), (req, res) => {
  const b = req.body || {};
  const signers = (Array.isArray(b.signers) ? b.signers : []).slice(0, 8).map((x) => ({
    group: x.group === 'reviewed' ? 'reviewed' : 'performed',
    position: String(x.position || '').trim().slice(0, 120),
    rank: String(x.rank || '').trim().slice(0, 80),
    name: String(x.name || '').trim().slice(0, 80),
    sig: /^sig[1-5]$/.test(x.sig) ? x.sig : '',
  })).filter((x) => x.name || x.position);
  setSetting('report', {
    orgLines: strList(b.orgLines, 4), orgEnglish: strList(b.orgEnglish, 4), contactLines: strList(b.contactLines, 6),
    title: strList(b.title, 3), titleEnglish: String(b.titleEnglish || '').trim().slice(0, 200),
    performedLabel: String(b.performedLabel || '').trim().slice(0, 60), reviewedLabel: String(b.reviewedLabel || '').trim().slice(0, 60),
    signers, footer: strList(b.footer, 4, 300), stampOnReleased: b.stampOnReleased !== false,
  });
  res.json({ ok: true });
});
app.post('/api/settings/report/reset', needAdmin, (_req, res) => {
  db.prepare("DELETE FROM settings WHERE key = 'report'").run();
  res.json({ ok: true });
});
const validImageKey = (k) => IMAGE_KEYS.includes(k);
app.get('/api/settings/report/image/:key', needAdmin, (req, res) => {
  const p = validImageKey(req.params.key) && imagePath(req.params.key);
  if (!p) return res.status(404).end();
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(p);
});
app.post('/api/settings/report/image/:key', needAdmin, express.raw({ type: () => true, limit: '3mb' }), (req, res) => {
  const key = req.params.key;
  if (!validImageKey(key)) return res.status(400).json({ error: 'Буруу түлхүүр' });
  const buf = req.body;
  const isPng = buf?.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = buf?.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (!isPng && !isJpg) return res.status(400).json({ error: 'Зөвхөн PNG эсвэл JPG зураг оруулна уу' });
  for (const ext of ['png', 'jpg']) fs.rmSync(path.join(UPLOAD_DIR, `${key}.${ext}`), { force: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, `${key}.${isPng ? 'png' : 'jpg'}`), buf, { mode: 0o600 });
  res.json({ ok: true });
});
app.delete('/api/settings/report/image/:key', needAdmin, (req, res) => {
  if (!validImageKey(req.params.key)) return res.status(400).json({ error: 'Буруу түлхүүр' });
  for (const ext of ['png', 'jpg']) fs.rmSync(path.join(UPLOAD_DIR, `${req.params.key}.${ext}`), { force: true });
  res.json({ ok: true });
});
// Жишээ PDF ("ЖИШЭЭ" усан тэмдэгтэй) — бланк, тамга, гарын үсгийг шалгахад
app.get('/api/settings/report/preview.pdf', needAdmin, (_req, res) => {
  const R = (method, indicator, norm, value) => ({ method, indicator, norm, value, unit: null });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Cache-Control', 'no-store');
  writeResultPdf(res, { reg_no: '2026.Х.000', client_name: 'Жишээ ХХК', name: 'Жишээ дээж', test_qty: '3кг', origin_country: 'Монгол', analyst_code: '01, 02',
    test_start_date: '2026-09-28', test_end_date: '2026-10-06', production_expiry: '2026.06.29 2027.06.28', status: 'Хариу гарсан', compliance: 'pass' },
    [R('MNS CAC 2233:75', 'Чийглэг, %', '14.0', '10.23'), R('MNS CAC 2233:75', 'Хүчиллэг, ⁰Н', '4.0', '2.14'), R('MNS ISO 6579-1:2020', 'Salmonella ssp', '25г-д илрэхгүй', 'Илрээгүй')],
    { preview: true });
});

// Шинжилгээний хариуны PDF (харилцагч: зөвхөн өөрийн, хариу гарсан дээж; админ: бүгд)
app.get('/api/samples/:id/report.pdf', needLogin, (req, res) => {
  const data = loadSample(req, req.params.id);
  if (!data) return res.status(404).json({ error: 'Дээж олдсонгүй' });
  if (req.session.role !== 'admin' && data.sample.status !== 'Хариу гарсан')
    return res.status(403).json({ error: 'Шинжилгээний хариу хараахан гараагүй байна' });
  const safe = String(data.sample.reg_no).replace(/[^\w.-]+/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `attachment; filename="hariu-${safe}.pdf"; filename*=UTF-8''${encodeURIComponent(`Шинжилгээний хариу ${data.sample.reg_no}.pdf`)}`);
  writeResultPdf(res, data.sample, data.results);
});

app.get('/api/samples/:id', needLogin, (req, res) => {
  const data = loadSample(req, req.params.id);
  if (!data) return res.status(404).json({ error: 'Дээж олдсонгүй' });
  res.json(data);
});

const SAMPLE_FIELDS = [
  'category', 'name', 'batch_no', 'received_date', 'registered_by', 'origin_country', 'production_expiry',
  'model_qty', 'test_qty', 'analysis_type', 'status', 'result_date', 'compliance', 'failed_indicators', 'conclusion',
  'analyst_code', 'test_start_date', 'test_end_date',
];

function cleanSampleBody(body) {
  const out = {};
  for (const f of SAMPLE_FIELDS) {
    if (!(f in body)) continue;
    const v = body[f] == null ? null : String(body[f]).trim().slice(0, 2000) || null;
    out[f] = v;
  }
  if ('received_date' in out) out.received_date = out.received_date ? parseDate(out.received_date) : null;
  if ('result_date' in out) out.result_date = out.result_date ? parseDate(out.result_date) : null;
  if ('test_start_date' in out) out.test_start_date = out.test_start_date ? parseDate(out.test_start_date) : null;
  if ('test_end_date' in out) out.test_end_date = out.test_end_date ? parseDate(out.test_end_date) : null;
  if ('status' in out && !STATUSES.includes(out.status)) out.status = 'Хүлээн авсан';
  if ('compliance' in out && !['pass', 'fail'].includes(out.compliance)) out.compliance = null;
  if (out.received_date) out.month = Number(out.received_date.slice(5, 7));
  return out;
}

function saveResults(sampleId, results) {
  db.prepare('DELETE FROM results WHERE sample_id = ?').run(sampleId);
  const ins = db.prepare('INSERT INTO results (sample_id, discipline, indicator, value, unit, norm, method, pass) VALUES (?,?,?,?,?,?,?,?)');
  for (const r of results) {
    const indicator = String(r.indicator || '').trim();
    if (!indicator) continue;
    const s = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, 500));
    ins.run(
      sampleId,
      DISCIPLINES.includes(r.discipline) ? r.discipline : DISCIPLINES[0],
      indicator.slice(0, 300),
      s(r.value),
      s(r.unit),
      s(r.norm),
      s(r.method),
      r.pass === 1 || r.pass === true || r.pass === '1' ? 1 : r.pass === 0 || r.pass === false || r.pass === '0' ? 0 : null
    );
  }
  // Үзүүлэлтүүдээс стандарт хангасан эсэхийг автоматаар тооцох
  const rows = db.prepare('SELECT indicator, pass FROM results WHERE sample_id = ?').all(sampleId);
  if (rows.length) {
    const failed = rows.filter((r) => r.pass === 0).map((r) => r.indicator);
    const allPass = rows.every((r) => r.pass === 1);
    if (failed.length) db.prepare("UPDATE samples SET compliance = 'fail', failed_indicators = ? WHERE id = ?").run(failed.join(', '), sampleId);
    else if (allPass) db.prepare("UPDATE samples SET compliance = 'pass', failed_indicators = NULL WHERE id = ?").run(sampleId);
  }
}

app.post('/api/samples', needAdmin, express.json(), (req, res) => {
  const body = req.body || {};
  const data = cleanSampleBody(body);
  let credentials = null;
  const created = transaction(() => {
    let clientId = Number(body.client_id) || null;
    if (!clientId) {
      if (!String(body.client_name || '').trim()) throw Object.assign(new Error('Харилцагчийн нэр оруулна уу'), { status: 400 });
      const { client, code } = upsertClient({ name: body.client_name, kind: body.client_kind === 'ХЦА' ? 'ХЦА' : 'ААНБ', contact: body.client_contact || null });
      clientId = client.id;
      if (code) credentials = { name: client.name, username: client.username, code };
    }
    const regNo = String(body.reg_no || '').trim() || autoRegNo(data.category);
    if (db.prepare('SELECT 1 FROM samples WHERE reg_no = ?').get(regNo))
      throw Object.assign(new Error('Энэ бүртгэлийн дугаар аль хэдийн бүртгэлтэй байна'), { status: 409 });
    const fields = { category: 'Бусад', status: 'Хүлээн авсан', ...data, received_date: data.received_date || new Date().toISOString().slice(0, 10) };
    fields.month = Number(fields.received_date.slice(5, 7));
    const keys = Object.keys(fields);
    const info = db
      .prepare(`INSERT INTO samples (reg_no, client_id, ${keys.join(',')}) VALUES (?, ?, ${keys.map(() => '?').join(',')})`)
      .run(regNo, clientId, ...keys.map((k) => fields[k]));
    if (Array.isArray(body.results)) saveResults(info.lastInsertRowid, body.results);
    return info.lastInsertRowid;
  });
  res.json({ id: created, credentials });
});

function autoRegNo(category) {
  const year = new Date().getFullYear();
  const prefix = { 'Ундны ус': 'У', 'Хүнсний бүтээгдэхүүн': 'Х', 'Хөрс': 'Хө', 'Арчдас': 'Ач', 'Агаар': 'Аг', 'Ариун материал': 'АМ', 'Материал': 'М' }[category] || 'Б';
  const base = `${year}.${prefix}.`;
  const rows = db.prepare('SELECT reg_no FROM samples WHERE reg_no LIKE ?').all(`${base}%`);
  const max = rows.reduce((m, r) => Math.max(m, Number(r.reg_no.slice(base.length).match(/^\d+/)?.[0] || 0)), 0);
  return `${base}${String(max + 1).padStart(3, '0')}`;
}

app.put('/api/samples/:id', needAdmin, express.json(), (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT 1 FROM samples WHERE id = ?').get(id)) return res.status(404).json({ error: 'Дээж олдсонгүй' });
  const data = cleanSampleBody(req.body || {});
  const prevStatus = db.prepare('SELECT status FROM samples WHERE id = ?').get(id).status;
  transaction(() => {
    const keys = Object.keys(data);
    if (keys.length) db.prepare(`UPDATE samples SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => data[k]), id);
    if (Array.isArray(req.body.results)) saveResults(id, req.body.results);
    // Хариу гарсан гэж тэмдэглэхэд огноо автоматаар бөглөх
    db.prepare("UPDATE samples SET result_date = COALESCE(result_date, date('now','localtime')) WHERE id = ? AND status = 'Хариу гарсан'").run(id);
  });
  // Хариу шинээр гарсан бол харилцагчид имэйл мэдэгдэл
  const after = db.prepare('SELECT s.status, s.reg_no, s.name, s.compliance, c.name AS client_name, c.email, c.notify_email FROM samples s JOIN clients c ON c.id = s.client_id WHERE s.id = ?').get(id);
  if (prevStatus !== 'Хариу гарсан' && after.status === 'Хариу гарсан' && after.email && after.notify_email) {
    db.prepare("UPDATE samples SET result_notified_at = datetime('now') WHERE id = ?").run(id);
    sendResultNotification({
      to: [after.email],
      clientName: after.client_name,
      sampleRef: `${after.reg_no}${after.name ? ' · ' + after.name : ''}`,
      compliance: after.compliance,
      link: `${APP_URL()}/#/sample/${id}`,
    });
  }
  res.json(loadSample(req, id));
});

app.delete('/api/samples/:id', needAdmin, (req, res) => {
  db.prepare('DELETE FROM samples WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- Харилцагч ----------
app.get('/api/clients', needAdmin, (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.kind, c.contact, c.email, c.username, COUNT(s.id) AS samples,
         SUM(s.status = 'Хариу гарсан') AS released
       FROM clients c LEFT JOIN samples s ON s.client_id = c.id
       ${q ? 'WHERE c.name LIKE ? OR c.username LIKE ?' : ''}
       GROUP BY c.id ORDER BY samples DESC, c.name LIMIT 300`
    )
    .all(...(q ? [`%${q}%`, `%${q}%`] : []));
  res.json(rows);
});

app.post('/api/clients', needAdmin, express.json(), (req, res) => {
  const { name, kind, contact } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Нэр оруулна уу' });
  const { client, code } = upsertClient({ name, kind: kind === 'ХЦА' ? 'ХЦА' : 'ААНБ', contact });
  if (!code) return res.status(409).json({ error: 'Ийм нэртэй харилцагч бүртгэлтэй байна', id: client.id });
  res.json({ id: client.id, name: client.name, username: client.username, code });
});

app.post('/api/clients/:id/reset-code', needAdmin, (req, res) => {
  const c = db.prepare('SELECT * FROM clients WHERE id = ?').get(Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'Олдсонгүй' });
  const code = generateCode();
  setClientCode(c.id, code);
  db.prepare("DELETE FROM sessions WHERE role = 'client' AND subject_id = ?").run(c.id);
  res.json({ name: c.name, username: c.username, code });
});

app.put('/api/clients/:id', needAdmin, express.json(), (req, res) => {
  const id = Number(req.params.id);
  const { name, contact, username } = req.body || {};
  const uname = String(username || '').trim().toLowerCase();
  const email = String(req.body?.email || '').trim();
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Имэйл хаяг буруу байна' });
  if (uname && !/^[a-z0-9._-]{3,32}$/.test(uname)) return res.status(400).json({ error: 'Нэвтрэх нэр 3-32 латин үсэг/тоо байна' });
  if (uname && db.prepare('SELECT 1 FROM clients WHERE lower(username) = ? AND id != ?').get(uname, id))
    return res.status(409).json({ error: 'Энэ нэвтрэх нэр ашиглагдаж байна' });
  db.prepare('UPDATE clients SET name = COALESCE(?, name), contact = ?, username = COALESCE(?, username), email = ? WHERE id = ?').run(
    String(name || '').trim() || null,
    String(contact || '').trim() || null,
    uname || null,
    email || null,
    id
  );
  res.json({ ok: true });
});

// ---------- Нэвтрэх мэдээлэл татах ----------
// Хуучин харилцагчдын кодыг импортын CSV-ээс сэргээх (hash-тай тулгаж, зөвхөн таарсныг нь)
function backfillCodesFromCsv() {
  const missing = db.prepare('SELECT id, username, code_hash FROM clients WHERE code_enc IS NULL').all();
  if (!missing.length) return;
  const files = fs.readdirSync(DATA_DIR).filter((f) => /^credentials-.*\.csv$/.test(f)).sort().reverse(); // шинэ нь эхэнд
  const codes = new Map();
  const parse = (l) => {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) {
        if (c === '"' && l[i + 1] === '"') (cur += '"'), i++;
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') out.push(cur), (cur = '');
      else cur += c;
    }
    out.push(cur);
    return out;
  };
  for (const f of files) {
    const lines = fs.readFileSync(path.join(DATA_DIR, f), 'utf8').replace(/^﻿/, '').trim().split('\n');
    const head = parse(lines[0]);
    const iu = head.indexOf('Нэвтрэх нэр'), ic = head.indexOf('Код');
    if (iu < 0 || ic < 0) continue;
    for (const l of lines.slice(1)) {
      const r = parse(l);
      if (r[iu] && r[ic] && !codes.has(r[iu])) codes.set(r[iu], r[ic]);
    }
  }
  const upd = db.prepare('UPDATE clients SET code_enc = ? WHERE id = ?');
  let restored = 0;
  transaction(() => {
    for (const c of missing) {
      const code = codes.get(c.username);
      if (code && verifySecret(code, c.code_hash)) (upd.run(encryptCode(code), c.id), restored++);
    }
  });
  console.log(`Нэвтрэх код сэргээв: ${restored}/${missing.length}`);
}
backfillCodesFromCsv();

app.get('/api/clients/credentials/summary', needAdmin, (_req, res) => {
  const r = db.prepare('SELECT COUNT(*) total, SUM(code_enc IS NULL) missing FROM clients').get();
  res.json({ total: r.total, missing: r.missing || 0 });
});

// Код нь сэргээгдэхгүй (хуучин) харилцагчдад шинэ код үүсгэх
app.post('/api/clients/credentials/reset-missing', needAdmin, (_req, res) => {
  const rows = db.prepare('SELECT id FROM clients WHERE code_enc IS NULL').all();
  transaction(() => rows.forEach((r) => setClientCode(r.id, generateCode())));
  db.prepare(`DELETE FROM sessions WHERE role = 'client' AND subject_id IN (${rows.map(() => '?').join(',') || 'NULL'})`).run(...rows.map((r) => r.id));
  res.json({ reset: rows.length });
});

app.get('/api/clients/credentials.xlsx', needAdmin, (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = db
    .prepare(
      `SELECT c.username, c.code_enc, c.name, c.kind, c.contact, c.email, COUNT(s.id) AS samples
       FROM clients c LEFT JOIN samples s ON s.client_id = c.id
       ${q ? 'WHERE c.name LIKE ? OR c.username LIKE ?' : ''}
       GROUP BY c.id ORDER BY c.username`
    )
    .all(...(q ? [`%${q}%`, `%${q}%`] : []));
  const data = rows.map((r) => ({
    'Нэвтрэх нэр': r.username,
    Код: decryptCode(r.code_enc) || '(шинэчлэх шаардлагатай)',
    Харилцагч: r.name,
    Төрөл: r.kind,
    'Регистр / утас': r.contact || '',
    Имэйл: r.email || '',
    'Дээжийн тоо': r.samples,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 60 }, { wch: 7 }, { wch: 24 }, { wch: 28 }, { wch: 10 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Нэвтрэх мэдээлэл');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Disposition', `attachment; filename="nevtreh-medeelel-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  res.send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
});

// ---------- Статистик ----------
function computeStats(req) {
  const { where, params } = scopeWhere(req);
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const and = where.length ? 'AND' : 'WHERE';
  const all = (sql) => db.prepare(sql).all(...params);
  const one = (sql) => db.prepare(sql).get(...params);
  const base = `FROM samples s JOIN clients c ON c.id = s.client_id`;
  const stats = {
    totals: one(`SELECT COUNT(*) total,
        SUM(s.status = 'Хариу гарсан') released,
        SUM(s.status = 'Шинжилж байна') in_progress,
        SUM(s.status = 'Хүлээн авсан') received,
        SUM(s.compliance = 'pass') pass,
        SUM(s.compliance = 'fail') fail,
        COUNT(DISTINCT s.client_id) clients
      ${base} ${w}`),
    byCategory: all(`SELECT s.category AS key, COUNT(*) n, SUM(s.compliance='fail') fail ${base} ${w} GROUP BY 1 ORDER BY 2 DESC`),
    byMonthCategory: all(`SELECT s.month AS month, s.category AS category, COUNT(*) n ${base} ${w} ${and} s.month IS NOT NULL GROUP BY 1, 2`),
    byAnalysis: all(`SELECT COALESCE(s.analysis_type, 'Тодорхойгүй') AS key, COUNT(*) n ${base} ${w} GROUP BY 1 ORDER BY 2 DESC`),
    byKind: all(`SELECT c.kind AS key, COUNT(*) n ${base} ${w} GROUP BY 1 ORDER BY 2 DESC`),
    turnaround: one(`SELECT ROUND(AVG(julianday(s.result_date) - julianday(s.received_date)), 1) AS avg_days, COUNT(*) n
      ${base} ${w} ${and} s.result_date IS NOT NULL AND s.received_date IS NOT NULL`),
    failedIndicators: all(`SELECT r.indicator AS key, COUNT(*) n FROM results r JOIN samples s ON s.id = r.sample_id
      JOIN clients c ON c.id = s.client_id ${w} ${and} r.pass = 0 GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
  };
  if (req.session.role === 'admin') {
    stats.topClients = all(`SELECT c.name AS key, c.kind, COUNT(*) n, SUM(s.compliance='fail') fail ${base} GROUP BY c.id ORDER BY 3 DESC LIMIT 10`);
  }
  return stats;
}
app.get('/api/stats', needLogin, (req, res) => res.json(computeStats(req)));

// ---------- Excel импорт / экспорт ----------
app.post('/api/import', needAdmin, express.raw({ type: () => true, limit: '30mb' }), (req, res) => {
  if (!req.body?.length) return res.status(400).json({ error: 'Файл хоосон байна' });
  let summary;
  try {
    summary = importWorkbook(req.body);
  } catch (e) {
    return res.status(400).json({ error: `Excel уншихад алдаа гарлаа: ${e.message}` });
  }
  writeCredentialsCsv(summary.credentials);
  res.json(summary);
});

app.get('/api/export.xlsx', needAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.reg_no AS "Бүртгэлийн дугаар", c.name AS "Харилцагч", c.kind AS "Төрөл", s.category AS "Ангилал",
        s.name AS "Дээжийн нэр", s.received_date AS "Хүлээн авсан", s.analysis_type AS "Шинжилгээний төрөл",
        s.status AS "Төлөв", s.result_date AS "Хариу олгосон",
        CASE s.compliance WHEN 'pass' THEN '+' WHEN 'fail' THEN '-' END AS "Стандарт",
        s.failed_indicators AS "Хангаагүй үзүүлэлт", s.conclusion AS "Дүгнэлт"
       FROM samples s JOIN clients c ON c.id = s.client_id ORDER BY s.id`
    )
    .all();
  const results = db
    .prepare(
      `SELECT s.reg_no AS "Бүртгэлийн дугаар", r.discipline AS "Чиглэл", r.indicator AS "Үзүүлэлт", r.value AS "Хариу",
        r.unit AS "Нэгж", r.norm AS "Зөвшөөрөгдөх", r.method AS "Арга",
        CASE r.pass WHEN 1 THEN '+' WHEN 0 THEN '-' END AS "Стандарт"
       FROM results r JOIN samples s ON s.id = r.sample_id ORDER BY s.id, r.id`
    )
    .all();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Дээж');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(results), 'Үзүүлэлт');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="lab-export-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  res.send(buf);
});

// ---------- AI зөвлөх ----------
app.post(
  '/api/ai/chat',
  needLogin,
  express.json({ limit: '200kb' }),
  asyncH(async (req, res) => {
    if (!aiConfigured())
      return res.status(503).json({ error: 'AI тохируулаагүй байна. Серверийн .env файлд ANTHROPIC_API_KEY нэмнэ үү.' });
    const { mode, sampleId, messages } = req.body || {};
    const history = Array.isArray(messages) ? messages : [];
    if (mode === 'overview') {
      if (req.session.role !== 'admin') return res.status(403).json({ error: 'Зөвхөн админд' });
      return streamAdvice(res, { mode, stats: computeStats(req), history });
    }
    const data = loadSample(req, sampleId);
    if (!data) return res.status(404).json({ error: 'Дээж олдсонгүй' });
    if (!data.released) return res.status(400).json({ error: 'Шинжилгээний хариу хараахан гараагүй байна.' });
    return streamAdvice(res, { mode: 'sample', sample: data.sample, results: data.results, history });
  })
);

// ---------- Мессеж (админ ↔ харилцагч) ----------
// Харилцагч бүр лабораторитой нэг ярианы урсгалтай; бүх админ нэг inbox хуваалцана.
const MSG_SELECT = `SELECT m.id, m.client_id, m.sender, m.body, m.read_at, m.created_at, m.sample_id,
    s.reg_no AS sample_reg_no, s.name AS sample_name, a.full_name AS admin_name
  FROM messages m LEFT JOIN samples s ON s.id = m.sample_id LEFT JOIN admins a ON a.id = m.admin_id`;

function cleanBody(v) {
  const body = String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, 2000);
  if (!body) throw Object.assign(new Error('Мессеж хоосон байна'), { status: 400 });
  return body;
}

// Энгийн хязгаар: хэрэглэгч тутамд минутад 20 мессеж
const msgRate = new Map();
function msgRateOk(key) {
  const now = Date.now();
  const list = (msgRate.get(key) || []).filter((t) => now - t < 60_000);
  list.push(now);
  msgRate.set(key, list);
  return list.length <= 20;
}

// ---- Имэйл мэдэгдэл ----
// Нэг ярианаас дараалан ирсэн мессежүүдэд 10 минутад нэгээс олон имэйл явуулахгүй (хүлээн авагч уншаагүй бол).
const lastNotified = new Map();
const NOTIFY_GAP_MS = 10 * 60_000;
function notifyNewMessage(msg) {
  if (!mailConfigured()) return;
  const key = `${msg.sender}:${msg.client_id}`;
  const unreadFromSender = db
    .prepare('SELECT COUNT(*) n FROM messages WHERE client_id = ? AND sender = ? AND read_at IS NULL')
    .get(msg.client_id, msg.sender).n;
  const last = lastNotified.get(key) || 0;
  if (unreadFromSender > 1 && Date.now() - last < NOTIFY_GAP_MS) return;
  const client = db.prepare('SELECT name, email, notify_email FROM clients WHERE id = ?').get(msg.client_id);
  let to = [];
  let fromName;
  let link;
  if (msg.sender === 'client') {
    const envList = String(process.env.ADMIN_NOTIFY_EMAILS || '').split(',').map((e) => e.trim()).filter(isValidEmail);
    const adminEmails = db.prepare('SELECT email FROM admins WHERE notify_email = 1 AND email IS NOT NULL').all().map((r) => r.email);
    to = [...new Set([...envList, ...adminEmails])];
    fromName = client.name;
    link = `${APP_URL()}/#/messages/${msg.client_id}`;
  } else {
    if (client.notify_email && client.email) to = [client.email];
    fromName = 'Лаборатори';
    link = `${APP_URL()}/#/messages`;
  }
  if (!to.length) {
    console.warn(`Имэйл мэдэгдэл алгасав: ${msg.sender === 'client' ? 'админд' : 'харилцагчид'} хүлээн авагчийн имэйл тохируулаагүй эсвэл мэдэгдэл унтраалттай.`);
    return;
  }
  lastNotified.set(key, Date.now());
  sendMessageNotification({
    to,
    fromName,
    clientName: client.name,
    body: msg.body,
    sampleRef: msg.sample_reg_no ? `${msg.sample_reg_no}${msg.sample_name ? ' · ' + msg.sample_name : ''}` : null,
    link,
  });
}

// Өөрийн мэдэгдлийн тохиргоо (админ ба харилцагч хоёуланд)
app.get('/api/notify-settings', needLogin, (req, res) => {
  const table = req.session.role === 'admin' ? 'admins' : 'clients';
  const r = db.prepare(`SELECT email, notify_email FROM ${table} WHERE id = ?`).get(req.session.subject_id);
  const adminFallback = req.session.role === 'admin' && String(process.env.ADMIN_NOTIFY_EMAILS || '').split(',').some((e) => isValidEmail(e.trim()));
  res.json({ email: r.email || '', notify_email: !!r.notify_email, mail_enabled: mailConfigured(), recipient_configured: !!r.email || adminFallback });
});
app.put('/api/notify-settings', needLogin, express.json(), (req, res) => {
  const email = String(req.body?.email || '').trim();
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Имэйл хаяг буруу байна' });
  const table = req.session.role === 'admin' ? 'admins' : 'clients';
  db.prepare(`UPDATE ${table} SET email = ?, notify_email = ? WHERE id = ?`).run(email || null, req.body?.notify_email === false ? 0 : 1, req.session.subject_id);
  res.json({ ok: true });
});

app.get('/api/messages/unread', needLogin, (req, res) => {
  const n =
    req.session.role === 'admin'
      ? db.prepare("SELECT COUNT(*) n FROM messages WHERE sender = 'client' AND read_at IS NULL").get().n
      : db.prepare("SELECT COUNT(*) n FROM messages WHERE client_id = ? AND sender = 'admin' AND read_at IS NULL").get(req.session.subject_id).n;
  res.json({ unread: n });
});

// Админ: яриануудын жагсаалт (сүүлийн мессеж, уншаагүй тоо)
app.get('/api/messages/threads', needAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id AS client_id, c.name, c.kind, c.username,
         lm.body AS last_body, lm.sender AS last_sender, lm.created_at AS last_at,
         (SELECT COUNT(*) FROM messages u WHERE u.client_id = c.id AND u.sender = 'client' AND u.read_at IS NULL) AS unread
       FROM clients c
       JOIN messages lm ON lm.id = (SELECT MAX(id) FROM messages WHERE client_id = c.id)
       ORDER BY lm.id DESC LIMIT 200`
    )
    .all();
  res.json(rows);
});

function threadFor(clientId, viewerRole) {
  // Нөгөө талын илгээсэн мессежүүдийг уншсан гэж тэмдэглэнэ
  const other = viewerRole === 'admin' ? 'client' : 'admin';
  db.prepare("UPDATE messages SET read_at = datetime('now') WHERE client_id = ? AND sender = ? AND read_at IS NULL").run(clientId, other);
  return db.prepare(`${MSG_SELECT} WHERE m.client_id = ? ORDER BY m.id DESC LIMIT 300`).all(clientId).reverse();
}

function sampleForClient(sampleId, clientId) {
  if (!sampleId) return null;
  const s = db.prepare('SELECT id FROM samples WHERE id = ? AND client_id = ?').get(Number(sampleId), clientId);
  return s ? s.id : null;
}

// Харилцагч: өөрийн яриа
app.get('/api/messages', needLogin, (req, res) => {
  if (req.session.role !== 'client') return res.status(400).json({ error: 'Админ /api/messages/:clientId ашиглана' });
  res.json({ messages: threadFor(req.session.subject_id, 'client') });
});
app.post('/api/messages', needLogin, express.json({ limit: '20kb' }), (req, res) => {
  if (req.session.role !== 'client') return res.status(400).json({ error: 'Буруу хүсэлт' });
  if (!msgRateOk(`c${req.session.subject_id}`)) return res.status(429).json({ error: 'Хэт олон мессеж илгээлээ. Түр хүлээнэ үү.' });
  const clientId = req.session.subject_id;
  const info = db
    .prepare("INSERT INTO messages (client_id, sender, sample_id, body) VALUES (?, 'client', ?, ?)")
    .run(clientId, sampleForClient(req.body?.sample_id, clientId), cleanBody(req.body?.body));
  const msg = db.prepare(`${MSG_SELECT} WHERE m.id = ?`).get(info.lastInsertRowid);
  notifyNewMessage(msg);
  res.json(msg);
});

// Админ: тухайн харилцагчтай яриа
app.get('/api/messages/:clientId', needAdmin, (req, res) => {
  const c = db.prepare('SELECT id, name, kind, username, contact FROM clients WHERE id = ?').get(Number(req.params.clientId));
  if (!c) return res.status(404).json({ error: 'Харилцагч олдсонгүй' });
  const samples = db.prepare('SELECT id, reg_no, name FROM samples WHERE client_id = ? ORDER BY id DESC LIMIT 100').all(c.id);
  res.json({ client: c, samples, messages: threadFor(c.id, 'admin') });
});
app.post('/api/messages/:clientId', needAdmin, express.json({ limit: '20kb' }), (req, res) => {
  const clientId = Number(req.params.clientId);
  if (!db.prepare('SELECT 1 FROM clients WHERE id = ?').get(clientId)) return res.status(404).json({ error: 'Харилцагч олдсонгүй' });
  if (!msgRateOk(`a${req.session.subject_id}`)) return res.status(429).json({ error: 'Хэт олон мессеж илгээлээ. Түр хүлээнэ үү.' });
  const info = db
    .prepare("INSERT INTO messages (client_id, sender, admin_id, sample_id, body) VALUES (?, 'admin', ?, ?, ?)")
    .run(clientId, req.session.subject_id, sampleForClient(req.body?.sample_id, clientId), cleanBody(req.body?.body));
  const msg = db.prepare(`${MSG_SELECT} WHERE m.id = ?`).get(info.lastInsertRowid);
  notifyNewMessage(msg);
  res.json(msg);
});

// ---------- Чатбот (n8n) ----------
// Вэб чат → энэ сервер (эрх шалгаж, зөвхөн тухайн хэрэглэгчийн өгөгдлийг хавсаргана) → n8n webhook → AI Agent
const N8N_URL = process.env.N8N_CHAT_WEBHOOK_URL || '';
const N8N_SECRET = process.env.N8N_SHARED_SECRET || '';
const PUBLIC_API_URL = process.env.PUBLIC_API_URL || `http://localhost:${PORT}`;
const chatbotConfigured = () => Boolean(N8N_URL && N8N_SECRET);

function clientChatContext(clientId) {
  const c = db.prepare('SELECT name, kind, username FROM clients WHERE id = ?').get(clientId);
  const samples = db
    .prepare(`SELECT * FROM samples WHERE client_id = ? ORDER BY COALESCE(received_date, '') DESC, id DESC LIMIT 100`)
    .all(clientId);
  const resStmt = db.prepare('SELECT discipline, indicator, value, unit, norm, pass FROM results WHERE sample_id = ? ORDER BY id');
  return {
    client: c,
    samples: samples.map((s) => {
      const released = s.status === 'Хариу гарсан';
      return {
        reg_no: s.reg_no,
        name: s.name,
        category: s.category,
        received: s.received_date || (s.month ? `${s.month}-р сар` : null),
        analysis_type: s.analysis_type,
        status: s.status,
        ...(released
          ? {
              result_date: s.result_date,
              compliance: s.compliance === 'pass' ? 'хангасан' : s.compliance === 'fail' ? 'хангаагүй' : 'тодорхойгүй',
              failed_indicators: s.failed_indicators,
              conclusion: s.conclusion,
              results: resStmt.all(s.id).map((r) => ({ ...r, pass: r.pass === 1 ? 'хангасан' : r.pass === 0 ? 'хангаагүй' : null })),
            }
          : {}),
      };
    }),
  };
}

app.get('/api/chatbot/status', needLogin, (_req, res) => res.json({ enabled: chatbotConfigured() }));

app.post(
  '/api/chatbot',
  needLogin,
  express.json({ limit: '50kb' }),
  asyncH(async (req, res) => {
    if (!chatbotConfigured()) return res.status(503).json({ error: 'Чатбот тохируулагдаагүй байна (N8N_CHAT_WEBHOOK_URL, N8N_SHARED_SECRET).' });
    const message = String(req.body?.message || '').trim().slice(0, 4000);
    if (!message) return res.status(400).json({ error: 'Мессеж хоосон байна' });
    const { role, subject_id: subjectId, token } = req.session;
    const who = me(role, subjectId);
    // n8n-ийн санах ой (Simple Memory) нь нэвтрэлт бүрээр тусдаа яриа хадгална
    const sessionId = `${role}-${subjectId}-${crypto.createHash('sha256').update(token).digest('hex').slice(0, 16)}`;
    const payload = {
      role,
      sessionId,
      message,
      today: new Date().toISOString().slice(0, 10),
      user: { name: who.name, username: who.username, kind: who.kind || null },
      context: role === 'admin' ? { stats: computeStats(req) } : clientChatContext(subjectId),
      toolBaseUrl: PUBLIC_API_URL, // хэрэглэгчийн агент зөвхөн стандартын каталог хайх хэрэгсэлтэй
    };
    let r;
    try {
      r = await fetch(N8N_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Lab-Secret': N8N_SECRET },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(180_000),
      });
    } catch (e) {
      console.error('n8n холболт:', e.message);
      return res.status(502).json({ error: 'n8n чатбот сервертэй холбогдож чадсангүй. n8n ажиллаж байгаа эсэхийг шалгана уу.' });
    }
    const text = await r.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = { reply: text };
    }
    if (Array.isArray(data)) data = data[0] || {};
    if (!r.ok) {
      console.error('n8n алдаа:', r.status, text.slice(0, 300));
      return res.status(502).json({ error: 'Чатбот хариу өгөхөд алдаа гарлаа.' });
    }
    const reply = String(data.reply ?? data.output ?? data.text ?? '').trim();
    res.json({ reply: reply || 'Уучлаарай, хариу хоосон ирлээ.' });
  })
);

// n8n дээрх админы агентын хэрэгслүүд (HTTP Request Tool) — зөвхөн нууц түлхүүрээр
function n8nAuth(req, res, next) {
  const got = Buffer.from(String(req.headers['x-lab-secret'] || ''));
  const want = Buffer.from(N8N_SECRET);
  if (!N8N_SECRET || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(401).json({ error: 'unauthorized' });
  next();
}

app.get('/api/n8n/samples', n8nAuth, (req, res) => {
  const { q, category, status, compliance, month } = req.query;
  const where = [];
  const params = [];
  if (q) {
    where.push('(s.reg_no LIKE ? OR s.name LIKE ? OR c.name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (category) (where.push('s.category LIKE ?'), params.push(`%${category}%`));
  if (status) (where.push('s.status = ?'), params.push(status));
  if (compliance === 'pass' || compliance === 'fail') (where.push('s.compliance = ?'), params.push(compliance));
  if (month) (where.push('s.month = ?'), params.push(Number(month)));
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) n FROM samples s JOIN clients c ON c.id = s.client_id ${w}`).get(...params).n;
  const rows = db
    .prepare(
      `SELECT s.reg_no, s.name, s.category, c.name AS client, c.kind, s.received_date, s.month, s.analysis_type, s.status,
         s.result_date, s.compliance, s.failed_indicators
       FROM samples s JOIN clients c ON c.id = s.client_id ${w} ORDER BY s.id DESC LIMIT ?`
    )
    .all(...params, Math.min(Number(req.query.limit) || 20, 50));
  res.json({ total, shown: rows.length, rows });
});

// Стандартын каталог хайх (чатботын search_standards хэрэгсэл)
app.get('/api/n8n/standards', n8nAuth, (req, res) => {
  const q = String(req.query.q || '').slice(0, 200);
  const results = searchStandards(q, req.query.limit);
  res.json({
    query: q,
    source: 'estandard.gov.mn (Стандарт, хэмжил зүйн газар)',
    catalog: catalogInfo(),
    note: 'Төлөвийн код (status_code)-ийн утга тодорхойгүй: хүчин төгөлдөр эсэхийг estandard.gov.mn дээр шалгуулна уу. Бүтэн бичвэрийг estandard.gov.mn-д нэвтэрч үнэгүй татна.',
    results,
  });
});

app.get('/api/n8n/sample', n8nAuth, (req, res) => {
  const s = db
    .prepare(`SELECT s.*, c.name AS client, c.kind, c.contact FROM samples s JOIN clients c ON c.id = s.client_id WHERE s.reg_no = ?`)
    .get(String(req.query.reg_no || '').trim());
  if (!s) return res.status(404).json({ error: 'Ийм бүртгэлийн дугаартай дээж олдсонгүй' });
  const results = db.prepare('SELECT discipline, indicator, value, unit, norm, method, pass FROM results WHERE sample_id = ?').all(s.id);
  res.json({ sample: s, results });
});

// ---------- Google Sheet синк → "Шинжилгээний хариу гарлаа" имэйл (n8n) ----------
// n8n Sheet-ийг уншиж энд илгээнэ → дээж/харилцагч/хариуг синк хийж, мэдэгдэл очоогүй хариутай дээжүүдийг
// харилцагчаар бүлэглэн имэйлийн агуулга буцаана. n8n Gmail-ээр илгээгээд /api/n8n/notify-ack руу мэдэгдэнэ.
// RESULT_NOTIFY_TEST_TO тохируулсан бол бүх имэйл тэр хаяг руу (туршилтын горим), ack хадгалагдахгүй.
const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SITE_NAME = process.env.SITE_NAME || 'Хилийн цэргийн лаборатори';

function buildResultEmail(client, samples) {
  const url = APP_URL();
  const code = decryptCode(client.code_enc);
  const rows = samples
    .map((s) => {
      const v = s.compliance === 'pass' ? '<span style="color:#0f7a28;font-weight:bold">✓ Хангасан</span>' : s.compliance === 'fail' ? '<span style="color:#a82727;font-weight:bold">✕ Хангаагүй</span>' : '—';
      return `<tr><td style="padding:8px;border-bottom:1px solid #eef1f6">${escH(s.reg_no)}</td><td style="padding:8px;border-bottom:1px solid #eef1f6">${escH(s.name || s.category)}</td><td style="padding:8px;border-bottom:1px solid #eef1f6;white-space:nowrap">${escH(s.result_date || '')}</td><td style="padding:8px;border-bottom:1px solid #eef1f6">${v}${s.compliance === 'fail' && s.failed_indicators ? `<div style="font-size:11px;color:#a82727">${escH(s.failed_indicators)}</div>` : ''}</td></tr>`;
    })
    .join('');
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#18221d">
  <div style="background:#0f3d1e;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;border-bottom:3px solid #c9a227;font-weight:bold;font-size:17px">${escH(SITE_NAME)}</div>
  <div style="border:1px solid #dfe6e1;border-top:0;padding:22px;border-radius:0 0 10px 10px">
    <p style="margin:0 0 10px"><b>${escH(client.name)}</b> танаа,</p>
    <p style="margin:0 0 16px">Таны лабораторид өгсөн <b>${samples.length} дээжийн шинжилгээний хариу гарлаа</b>.</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px"><thead><tr style="background:#eef6f0;text-align:left">
      <th style="padding:8px">Бүртгэлийн №</th><th style="padding:8px">Дээж</th><th style="padding:8px">Хариу гарсан</th><th style="padding:8px">Стандарт</th></tr></thead><tbody>${rows}</tbody></table>
    <div style="background:#eef6f0;border-radius:12px;padding:14px 16px;margin-bottom:18px">
      <div style="font-weight:bold;margin-bottom:8px">Хариугаа сайтаас харах</div>
      <div>Сайт: <a href="${escH(url)}" style="color:#14532d;font-weight:bold">${escH(url)}</a></div>
      <div>Нэвтрэх нэр: <b style="font-family:monospace;font-size:15px">${escH(client.username)}</b></div>
      ${code ? `<div>Нэвтрэх код: <b style="font-family:monospace;font-size:15px">${escH(code)}</b></div>` : '<div>Нэвтрэх код: лабораториос авна уу.</div>'}
    </div>
    <p style="margin:0 0 18px"><a href="${escH(url)}" style="background:#c9a227;color:#18221d;text-decoration:none;padding:11px 20px;border-radius:10px;font-weight:bold">Сайтад нэвтрэх</a></p>
    <p style="margin:0;font-size:12px;color:#55617e">Сайтад нэвтэрч үзүүлэлт тус бүрийн хариу, AI тайлбар, дараагийн алхмын зөвлөгөөг харах, лабораторид мессеж бичих боломжтой.</p>
    <p style="margin:16px 0 0;font-size:11px;color:#8b93a7">Энэ имэйл автоматаар илгээгдсэн. Нэвтрэх кодоо бусдад бүү дамжуулаарай.</p>
  </div></div>`;
  return { subject: `Шинжилгээний хариу гарлаа — ${SITE_NAME}`, html };
}

app.post('/api/n8n/sheet-sync', n8nAuth, express.json({ limit: '25mb' }), (req, res) => {
  const sheet = String(req.body?.sheet || '').trim();
  const values = req.body?.values;
  if (!sheet || !Array.isArray(values)) return res.status(400).json({ error: 'sheet ба values шаардлагатай' });
  const rows = values.map((r) => (Array.isArray(r) ? r.map((c) => (c == null ? '' : String(c))) : []));
  const summary = { added: 0, skipped: 0, updated: 0, sheets: [], credentials: [] };
  let result;
  transaction(() => {
    result = processSheetRows(sheet, rows, { summary, sync: true });
  });
  if (!result) return res.status(400).json({ error: '"Д/д" гарчгийн мөр олдсонгүй' });
  if (summary.credentials.length) writeCredentialsCsv(summary.credentials);

  // Мэдэгдэл очоогүй хариутай дээжүүд (энэ Sheet-ээс), харилцагчаар бүлэглэх
  const ids = [...new Set(result.resultSampleIds)];
  const testTo = String(process.env.RESULT_NOTIFY_TEST_TO || '').trim();
  const notifiedCol = testTo ? 'result_test_notified_at' : 'result_notified_at';
  const pending = ids.length
    ? db
        .prepare(
          `SELECT s.id, s.reg_no, s.name, s.category, s.result_date, s.compliance, s.failed_indicators, s.client_id
           FROM samples s WHERE s.id IN (${ids.map(() => '?').join(',')}) AND s.${notifiedCol} IS NULL ORDER BY s.id`
        )
        .all(...ids)
    : [];
  const byClient = new Map();
  for (const s of pending) (byClient.get(s.client_id) || byClient.set(s.client_id, []).get(s.client_id)).push(s);
  const emails = [];
  const noEmail = [];
  for (const [clientId, list] of byClient) {
    const c = db.prepare('SELECT id, name, username, email, notify_email, code_enc FROM clients WHERE id = ?').get(clientId);
    if (!c.email || !c.notify_email) {
      noEmail.push({ client: c.name, samples: list.map((s) => s.reg_no) });
      continue;
    }
    const { subject, html } = buildResultEmail(c, list);
    emails.push({
      to: testTo || c.email,
      realTo: c.email,
      subject: testTo ? `[ТУРШИЛТ → ${c.email}] ${subject}` : subject,
      html,
      clientName: c.name,
      username: c.username,
      samples: list.map((s) => s.reg_no).join(', '),
      verdict: list.map((s) => (s.compliance === 'pass' ? 'Хангасан' : s.compliance === 'fail' ? 'Хангаагүй' : '—')).join(', '),
      sampleIds: list.map((s) => s.id),
      test: Boolean(testTo),
    });
  }
  res.json({ stats: { added: summary.added, updated: summary.updated, withResult: ids.length, pending: pending.length, emails: emails.length, noEmail }, emails });
});

app.post('/api/n8n/notify-ack', n8nAuth, express.json(), (req, res) => {
  const ids = (Array.isArray(req.body?.sampleIds) ? req.body.sampleIds : []).map(Number).filter(Boolean);
  // Туршилтын горимд тусдаа багананд тэмдэглэнэ — жинхэнэ горимд шилжихэд харилцагчид имэйл очно
  const col = process.env.RESULT_NOTIFY_TEST_TO ? 'result_test_notified_at' : 'result_notified_at';
  if (ids.length) db.prepare(`UPDATE samples SET ${col} = datetime('now') WHERE id IN (${ids.map(() => '?').join(',')})`).run(...ids);
  res.json({ acked: ids.length, test: col === 'result_test_notified_at' });
});

// ---------- Статик файл ----------
app.use(express.static(path.join(ROOT, 'public'), { index: 'index.html' }));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Олдсонгүй' }));
app.get('*', (req, res, next) => {
  if (!req.accepts('html')) return next();
  res.sendFile(path.join(ROOT, 'public', 'index.html'), (err) => {
    if (err) next(err);
  });
});

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  if (res.headersSent) return res.end();
  res.status(status).json({ error: status >= 500 ? 'Серверийн алдаа' : err.message });
});

initStandards();
app.listen(PORT, '0.0.0.0', () => console.log(`Лабораторийн систем: http://localhost:${PORT}`));
