// Админы шинжилгээний тайлан: жил / улирал / сараар дүн шинжилгээ, Excel · PDF · PowerPoint экспорт
import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';
import pptxgen from 'pptxgenjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { imagePath, reportSettings } from './report.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FONT_R = path.join(here, 'fonts', 'NotoSans-Regular.ttf');
const FONT_B = path.join(here, 'fonts', 'NotoSans-Bold.ttf');
const LOGO = path.join(here, '..', 'public', 'logo.jpg');

// Графикийн өнгө: баталгаажсан палитр (dataviz) + төлөвийн өнгө
const SERIES = ['257de0', 'f47230', '00b894', 'f2a600', 'ee7fac', '008a17'];
const C = { dark: '0f3d1e', green: '14532d', gold: 'c9a227', ink: '18221d', muted: '66756d', line: 'dfe6e1', light: 'f2f6f3', pass: '0aac23', fail: 'dc3c3d', blue: '257de0' };
const ROMAN = ['I', 'II', 'III', 'IV'];
const MONTHS = ['1-р сар', '2-р сар', '3-р сар', '4-р сар', '5-р сар', '6-р сар', '7-р сар', '8-р сар', '9-р сар', '10-р сар', '11-р сар', '12-р сар'];

// Дээжийн огноо: хүлээн авсан огноо, байхгүй бол бүртгэлийн дугаарын он (2026.…) + сар
const DATE_EXPR = `COALESCE(s.received_date, CASE WHEN s.month IS NOT NULL AND substr(s.reg_no,1,4) GLOB '[0-9][0-9][0-9][0-9]' THEN printf('%s-%02d-15', substr(s.reg_no,1,4), s.month) END)`;
const pad = (n) => String(n).padStart(2, '0');
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export function availableYears() {
  return db
    .prepare(`SELECT DISTINCT substr(${DATE_EXPR},1,4) AS y FROM samples s WHERE ${DATE_EXPR} IS NOT NULL ORDER BY y DESC`)
    .all()
    .map((r) => Number(r.y))
    .filter(Boolean);
}

/** period: {type:'year'|'quarter'|'month', year, q, m} → {from, to, label, buckets} */
export function resolvePeriod({ type = 'year', year, q, m } = {}) {
  const Y = Number(year) || new Date().getFullYear();
  if (type === 'quarter') {
    const Q = Math.min(Math.max(Number(q) || 1, 1), 4);
    const m0 = (Q - 1) * 3 + 1;
    return {
      type, year: Y, q: Q, from: `${Y}-${pad(m0)}-01`, to: `${Y}-${pad(m0 + 2)}-31`,
      label: `${Y} оны ${ROMAN[Q - 1]} улирал`, short: `${Y}-Q${Q}`,
      buckets: [0, 1, 2].map((k) => ({ label: MONTHS[m0 - 1 + k], from: `${Y}-${pad(m0 + k)}-01`, to: `${Y}-${pad(m0 + k)}-31` })),
      prev: Q === 1 ? { type, year: Y - 1, q: 4 } : { type, year: Y, q: Q - 1 },
    };
  }
  if (type === 'month') {
    const M = Math.min(Math.max(Number(m) || 1, 1), 12);
    const weeks = [[1, 7], [8, 14], [15, 21], [22, 31]];
    return {
      type, year: Y, m: M, from: `${Y}-${pad(M)}-01`, to: `${Y}-${pad(M)}-31`,
      label: `${Y} оны ${MONTHS[M - 1]}`, short: `${Y}-${pad(M)}`,
      buckets: weeks.map(([a, b], k) => ({ label: `${k + 1}-р 7 хоног`, from: `${Y}-${pad(M)}-${pad(a)}`, to: `${Y}-${pad(M)}-${pad(b)}` })),
      prev: M === 1 ? { type, year: Y - 1, m: 12 } : { type, year: Y, m: M - 1 },
    };
  }
  return {
    type: 'year', year: Y, from: `${Y}-01-01`, to: `${Y}-12-31`, label: `${Y} он`, short: `${Y}`,
    buckets: MONTHS.map((label, k) => ({ label, from: `${Y}-${pad(k + 1)}-01`, to: `${Y}-${pad(k + 1)}-31` })),
    quarters: [0, 1, 2, 3].map((k) => ({ label: `${ROMAN[k]} улирал`, from: `${Y}-${pad(k * 3 + 1)}-01`, to: `${Y}-${pad(k * 3 + 3)}-31` })),
    prev: { type: 'year', year: Y - 1 },
  };
}

function totalsFor(from, to) {
  const r = db
    .prepare(
      `SELECT COUNT(*) total, SUM(s.status='Хариу гарсан') released, SUM(s.compliance='pass') pass, SUM(s.compliance='fail') fail,
         COUNT(DISTINCT s.client_id) clients
       FROM samples s WHERE ${DATE_EXPR} BETWEEN ? AND ?`
    )
    .get(from, to);
  return { total: r.total || 0, released: r.released || 0, pass: r.pass || 0, fail: r.fail || 0, clients: r.clients || 0 };
}

export function computeReport(params) {
  const P = resolvePeriod(params);
  const W = `${DATE_EXPR} BETWEEN ? AND ?`;
  const args = [P.from, P.to];
  const t = totalsFor(P.from, P.to);
  const turnaround = db
    .prepare(`SELECT ROUND(AVG(julianday(s.result_date) - julianday(s.received_date)),1) d FROM samples s WHERE ${W} AND s.result_date IS NOT NULL AND s.received_date IS NOT NULL AND s.result_date >= s.received_date`)
    .get(...args).d;
  const totals = {
    ...t,
    pending: t.total - t.released,
    releasedRate: pct(t.released, t.total),
    failRate: pct(t.fail, t.pass + t.fail),
    turnaround: turnaround ?? null,
  };
  const PP = resolvePeriod(P.prev);
  const pt = totalsFor(PP.from, PP.to);
  const prev = { label: PP.label, ...pt, failRate: pct(pt.fail, pt.pass + pt.fail) };

  const bucket = (b) => {
    const x = totalsFor(b.from, b.to);
    return { label: b.label, total: x.total, released: x.released, pass: x.pass, fail: x.fail };
  };
  const trend = P.buckets.map(bucket);
  const quarters = P.quarters ? P.quarters.map(bucket) : null;

  const byCategory = db
    .prepare(
      `SELECT s.category key, COUNT(*) total, SUM(s.status='Хариу гарсан') released, SUM(s.compliance='pass') pass, SUM(s.compliance='fail') fail
       FROM samples s WHERE ${W} GROUP BY 1 ORDER BY 2 DESC`
    )
    .all(...args)
    .map((r) => ({ ...r, released: r.released || 0, pass: r.pass || 0, fail: r.fail || 0, failRate: pct(r.fail || 0, (r.pass || 0) + (r.fail || 0)) }));
  const byAnalysis = db.prepare(`SELECT COALESCE(s.analysis_type,'Тодорхойгүй') key, COUNT(*) n FROM samples s WHERE ${W} GROUP BY 1 ORDER BY 2 DESC`).all(...args);
  const byKind = db
    .prepare(`SELECT c.kind key, COUNT(*) n, SUM(s.compliance='fail') fail FROM samples s JOIN clients c ON c.id=s.client_id WHERE ${W} GROUP BY 1 ORDER BY 2 DESC`)
    .all(...args)
    .map((r) => ({ ...r, fail: r.fail || 0 }));
  const topClients = db
    .prepare(
      `SELECT c.name, c.kind, COUNT(*) n, SUM(s.status='Хариу гарсан') released, SUM(s.compliance='fail') fail
       FROM samples s JOIN clients c ON c.id=s.client_id WHERE ${W} GROUP BY c.id ORDER BY 3 DESC LIMIT 10`
    )
    .all(...args)
    .map((r) => ({ ...r, released: r.released || 0, fail: r.fail || 0 }));
  const failedIndicators = db
    .prepare(
      `SELECT r.indicator key, COUNT(*) n FROM results r JOIN samples s ON s.id=r.sample_id WHERE ${W} AND r.pass=0 GROUP BY 1 ORDER BY 2 DESC LIMIT 10`
    )
    .all(...args);
  const failedSamples = db
    .prepare(
      `SELECT s.reg_no, c.name client, s.category, s.name, s.result_date, s.failed_indicators failed
       FROM samples s JOIN clients c ON c.id=s.client_id WHERE ${W} AND s.compliance='fail' ORDER BY s.result_date DESC, s.id DESC`
    )
    .all(...args);
  const samples = db
    .prepare(
      `SELECT s.reg_no, c.name client, c.kind, s.category, s.name, s.received_date, s.analysis_type, s.status, s.result_date,
         s.compliance, s.failed_indicators
       FROM samples s JOIN clients c ON c.id=s.client_id WHERE ${W} ORDER BY ${DATE_EXPR}, s.id`
    )
    .all(...args);

  return { period: { type: P.type, year: P.year, q: P.q, m: P.m, label: P.label, short: P.short, from: P.from, to: P.to }, generatedAt: new Date().toISOString(), totals, prev, trend, quarters, byCategory, byAnalysis, byKind, topClients, failedIndicators, failedSamples, samples };
}

const change = (cur, prev) => (prev ? `${cur >= prev ? '+' : ''}${Math.round(((cur - prev) / prev) * 100)}%` : '—');
const compLabel = (c) => (c === 'pass' ? 'Хангасан' : c === 'fail' ? 'Хангаагүй' : '');
const labName = () => reportSettings().orgLines?.[1] || process.env.SITE_NAME || 'Хилийн цэргийн лаборатори';

// ====================== EXCEL ======================
export function reportToXlsx(R) {
  const wb = XLSX.utils.book_new();
  const T = R.totals;
  const summary = [
    [`${labName()} — шинжилгээний тайлан`],
    ['Хугацаа', R.period.label],
    ['Огноо', `${R.period.from} — ${R.period.to}`],
    [],
    ['Үзүүлэлт', 'Энэ үе', `Өмнөх үе (${R.prev.label})`, 'Өөрчлөлт'],
    ['Хүлээн авсан дээж', T.total, R.prev.total, change(T.total, R.prev.total)],
    ['Хариу гарсан', T.released, R.prev.released, change(T.released, R.prev.released)],
    ['Хүлээгдэж буй', T.pending, '', ''],
    ['Стандарт хангасан', T.pass, R.prev.pass, change(T.pass, R.prev.pass)],
    ['Стандарт хангаагүй', T.fail, R.prev.fail, change(T.fail, R.prev.fail)],
    ['Хангаагүй хувь (%)', T.failRate, R.prev.failRate, ''],
    ['Хариу гарсан хувь (%)', T.releasedRate, '', ''],
    ['Харилцагчийн тоо', T.clients, R.prev.clients, ''],
    ['Дундаж хугацаа (өдөр)', T.turnaround ?? '—', '', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(summary);
  ws['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 26 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Хураангуй');
  const sheet = (name, rows, cols) => {
    const s = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Мэдээлэл: 'Өгөгдөл алга' }]);
    if (cols) s['!cols'] = cols.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, s, name);
  };
  sheet('Хугацааны хандлага', R.trend.map((b) => ({ Үе: b.label, 'Хүлээн авсан': b.total, 'Хариу гарсан': b.released, Хангасан: b.pass, Хангаагүй: b.fail })), [16, 14, 14, 12, 12]);
  if (R.quarters) sheet('Улирлаар', R.quarters.map((b) => ({ Улирал: b.label, 'Хүлээн авсан': b.total, 'Хариу гарсан': b.released, Хангасан: b.pass, Хангаагүй: b.fail })), [14, 14, 14, 12, 12]);
  sheet('Ангиллаар', R.byCategory.map((c) => ({ Ангилал: c.key, 'Хүлээн авсан': c.total, 'Хариу гарсан': c.released, Хангасан: c.pass, Хангаагүй: c.fail, 'Хангаагүй %': c.failRate })), [24, 14, 14, 12, 12, 12]);
  sheet('Шинжилгээний төрөл', R.byAnalysis.map((a) => ({ 'Шинжилгээний төрөл': a.key, Тоо: a.n })), [34, 10]);
  sheet('Харилцагчийн төрөл', R.byKind.map((k) => ({ Төрөл: k.key, Тоо: k.n, Хангаагүй: k.fail })), [12, 10, 12]);
  sheet('Топ харилцагчид', R.topClients.map((c) => ({ Харилцагч: c.name, Төрөл: c.kind, Дээж: c.n, 'Хариу гарсан': c.released, Хангаагүй: c.fail })), [50, 8, 8, 14, 12]);
  sheet('Хангаагүй дээжүүд', R.failedSamples.map((f) => ({ 'Бүртгэлийн №': f.reg_no, Харилцагч: f.client, Ангилал: f.category, Дээж: f.name, 'Хариу гарсан': f.result_date, 'Хангаагүй үзүүлэлт': f.failed })), [16, 40, 20, 36, 14, 30]);
  sheet('Бүх дээж', R.samples.map((x) => ({ 'Бүртгэлийн №': x.reg_no, Харилцагч: x.client, Төрөл: x.kind, Ангилал: x.category, Дээж: x.name, 'Хүлээн авсан': x.received_date, 'Шинжилгээний төрөл': x.analysis_type, Төлөв: x.status, 'Хариу гарсан': x.result_date, Стандарт: compLabel(x.compliance), 'Хангаагүй үзүүлэлт': x.failed_indicators })), [16, 40, 8, 20, 36, 13, 22, 14, 13, 11, 30]);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// ====================== PDF ======================
export function reportToPdf(R, stream) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 40, bottom: 50, left: 44, right: 44 }, bufferPages: true, info: { Title: `Шинжилгээний тайлан ${R.period.label}` } });
  doc.registerFont('R', FONT_R);
  doc.registerFont('B', FONT_B);
  doc.pipe(stream);
  const L = doc.page.margins.left;
  const W = doc.page.width - L - doc.page.margins.right;
  const BOTTOM = () => doc.page.height - 70;
  const hex = (c) => `#${c}`;
  const ensure = (h) => {
    if (doc.y + h > BOTTOM()) doc.addPage();
  };
  const T = R.totals;

  // Толгой
  try {
    doc.image(imagePath('emblem') || LOGO, L, 38, { fit: [46, 46] });
  } catch {}
  doc.font('B').fontSize(14).fillColor(hex(C.dark)).text(labName(), L + 56, 42, { width: W - 56 });
  doc.font('R').fontSize(9.5).fillColor(hex(C.muted)).text('Шинжилгээний үйл ажиллагааны тайлан', L + 56, 62, { width: W - 56 });
  doc.rect(L, 92, W, 3).fill(hex(C.gold));
  doc.y = 108;
  doc.font('B').fontSize(18).fillColor(hex(C.ink)).text(`ШИНЖИЛГЭЭНИЙ ТАЙЛАН — ${R.period.label.toUpperCase()}`, L, doc.y, { width: W, align: 'center' });
  doc.font('R').fontSize(9.5).fillColor(hex(C.muted)).text(`${R.period.from.replace(/-/g, '.')} — ${R.period.to.replace(/-/g, '.')} · Өмнөх үе: ${R.prev.label}`, { width: W, align: 'center' });
  doc.moveDown(1);

  // KPI картууд
  const kpis = [
    ['Хүлээн авсан', T.total, `өмнөх үе: ${change(T.total, R.prev.total)}`],
    ['Хариу гарсан', T.released, `${T.releasedRate}% нь`],
    ['Хангасан', T.pass, ''],
    ['Хангаагүй', T.fail, `${T.failRate}%`],
    ['Харилцагч', T.clients, ''],
    ['Дундаж хугацаа', T.turnaround != null ? T.turnaround : '—', T.turnaround != null ? 'өдөр' : ''],
  ];
  const kw = (W - 5 * 8) / 6;
  const kh = 64;
  const ky = doc.y;
  kpis.forEach(([label, val, sub], i) => {
    const x = L + i * (kw + 8);
    doc.save().roundedRect(x, ky, kw, kh, 5).fill(hex(C.light)).restore();
    doc.rect(x, ky, kw, 3).fill(hex(i === 3 ? C.fail : C.gold));
    doc.font('B').fontSize(17).fillColor(hex(i === 3 ? C.fail : C.dark)).text(String(val), x + 4, ky + 10, { width: kw - 8, align: 'center', lineBreak: false });
    doc.font('R').fontSize(8).fillColor(hex(C.muted)).text(label, x + 4, ky + 35, { width: kw - 8, align: 'center', lineBreak: false });
    if (sub) doc.font('R').fontSize(7.5).fillColor(hex(C.ink)).text(sub, x + 4, ky + 48, { width: kw - 8, align: 'center', lineBreak: false });
  });
  doc.y = ky + kh + 16;

  // Багана график
  const barChart = (title, items, { valueKey = 'total', labelKey = 'label', color = C.blue, height = 150 } = {}) => {
    ensure(height + 50);
    doc.font('B').fontSize(12).fillColor(hex(C.dark)).text(title, L, doc.y);
    const top = doc.y + 8;
    const chartH = height - 30;
    const max = Math.max(1, ...items.map((x) => x[valueKey]));
    const n = items.length;
    const band = W / n;
    const bw = Math.min(26, band * 0.6);
    doc.moveTo(L, top + chartH).lineTo(L + W, top + chartH).lineWidth(0.6).strokeColor(hex(C.line)).stroke();
    items.forEach((it, k) => {
      const v = it[valueKey];
      const h = (v / max) * (chartH - 14);
      const x = L + k * band + (band - bw) / 2;
      if (h > 0) doc.rect(x, top + chartH - h, bw, h).fill(hex(color));
      doc.font('B').fontSize(7.5).fillColor(hex(C.ink)).text(String(v), x - 10, top + chartH - h - 11, { width: bw + 20, align: 'center' });
      doc.font('R').fontSize(7).fillColor(hex(C.muted)).text(String(it[labelKey]), L + k * band, top + chartH + 4, { width: band, align: 'center' });
    });
    doc.y = top + height + 4;
  };
  barChart(`Хүлээн авсан дээж — ${R.period.type === 'month' ? '7 хоногоор' : 'сараар'}`, R.trend);
  if (R.quarters) barChart('Улирлаар', R.quarters, { height: 120, color: C.green });

  // Хүснэгт
  const table = (title, head, rows, widths) => {
    ensure(60);
    doc.font('B').fontSize(12).fillColor(hex(C.dark)).text(title, L, doc.y);
    doc.moveDown(0.3);
    const ws = widths.map((w) => w * W);
    const drawHead = () => {
      const y = doc.y;
      doc.rect(L, y, W, 18).fill(hex(C.green));
      let x = L;
      head.forEach((h, k) => {
        doc.font('B').fontSize(8).fillColor('#ffffff').text(h, x + 4, y + 5, { width: ws[k] - 8, align: k ? 'right' : 'left' });
        x += ws[k];
      });
      doc.y = y + 18;
    };
    drawHead();
    if (!rows.length) {
      doc.font('R').fontSize(9).fillColor(hex(C.muted)).text('Өгөгдөл алга', L + 4, doc.y + 4);
      doc.moveDown(1);
      return;
    }
    rows.forEach((r, i) => {
      doc.font('R').fontSize(8.5);
      const h = Math.max(16, ...r.map((c, k) => doc.heightOfString(String(c ?? ''), { width: ws[k] - 8 }) + 6));
      if (doc.y + h > BOTTOM()) {
        doc.addPage();
        drawHead();
      }
      const y = doc.y;
      if (i % 2) doc.rect(L, y, W, h).fill(hex(C.light));
      let x = L;
      r.forEach((c, k) => {
        doc.font(k ? 'R' : 'B').fontSize(8.5).fillColor(hex(C.ink)).text(String(c ?? ''), x + 4, y + 3, { width: ws[k] - 8, align: k ? 'right' : 'left' });
        x += ws[k];
      });
      doc.y = y + h;
    });
    doc.moveDown(1);
  };
  table('Ангиллаар', ['Ангилал', 'Хүлээн авсан', 'Хариу гарсан', 'Хангасан', 'Хангаагүй', 'Хангаагүй %'], R.byCategory.map((c) => [c.key, c.total, c.released, c.pass, c.fail, `${c.failRate}%`]), [0.3, 0.14, 0.14, 0.14, 0.14, 0.14]);
  table('Шинжилгээний төрөл', ['Төрөл', 'Тоо'], R.byAnalysis.map((a) => [a.key, a.n]), [0.8, 0.2]);
  table('Хамгийн их дээж өгсөн харилцагчид', ['Харилцагч', 'Төрөл', 'Дээж', 'Хариу гарсан', 'Хангаагүй'], R.topClients.map((c) => [c.name, c.kind, c.n, c.released, c.fail]), [0.5, 0.1, 0.12, 0.14, 0.14]);
  if (R.failedIndicators.length) table('Хамгийн их давтагдсан хангаагүй үзүүлэлт', ['Үзүүлэлт', 'Тоо'], R.failedIndicators.map((f) => [f.key, f.n]), [0.8, 0.2]);
  table(`Стандарт хангаагүй дээжүүд (${R.failedSamples.length})`, ['Бүртгэлийн №', 'Харилцагч', 'Ангилал', 'Хангаагүй үзүүлэлт'], R.failedSamples.slice(0, 60).map((f) => [f.reg_no, f.client, f.category, f.failed || '—']), [0.18, 0.4, 0.18, 0.24]);
  if (R.failedSamples.length > 60) doc.font('R').fontSize(8.5).fillColor(hex(C.muted)).text(`… нийт ${R.failedSamples.length} дээж. Бүрэн жагсаалтыг Excel тайлангаас үзнэ үү.`, L, doc.y);

  // Хөл
  const range = doc.bufferedPageRange();
  const printed = new Date().toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', hour12: false });
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    const ob = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const fy = doc.page.height - 38;
    doc.moveTo(L, fy - 6).lineTo(L + W, fy - 6).lineWidth(0.6).strokeColor(hex(C.gold)).stroke();
    doc.font('R').fontSize(7.5).fillColor(hex(C.muted)).text(`${labName()} · ${R.period.label} · Үүсгэсэн: ${printed}`, L, fy, { width: W - 50, lineBreak: false });
    doc.text(`${p - range.start + 1}/${range.count}`, L + W - 50, fy, { width: 50, align: 'right', lineBreak: false });
    doc.page.margins.bottom = ob;
  }
  doc.end();
}

// ====================== POWERPOINT ======================
export async function reportToPptx(R) {
  const pptx = new pptxgen();
  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in
  pptx.title = `Шинжилгээний тайлан ${R.period.label}`;
  pptx.company = labName();
  const FONT = 'Arial';
  const T = R.totals;
  const emblem = imagePath('emblem') || LOGO;

  pptx.defineSlideMaster({
    title: 'LAB',
    background: { color: 'FFFFFF' },
    objects: [
      { rect: { x: 0, y: 0, w: '100%', h: 0.62, fill: { color: C.dark } } },
      { rect: { x: 0, y: 0.62, w: '100%', h: 0.05, fill: { color: C.gold } } },
      { image: { path: emblem, x: 12.55, y: 0.08, w: 0.46, h: 0.46 } },
      { text: { text: `${labName()} · ${R.period.label}`, options: { x: 0.4, y: 7.05, w: 9, h: 0.3, fontFace: FONT, fontSize: 10, color: C.muted } } },
    ],
    slideNumber: { x: 12.5, y: 7.05, w: 0.6, h: 0.3, fontFace: FONT, fontSize: 10, color: C.muted, align: 'right' },
  });
  const slide = (title) => {
    const s = pptx.addSlide({ masterName: 'LAB' });
    s.addText(title, { x: 0.4, y: 0.08, w: 11.8, h: 0.46, fontFace: FONT, fontSize: 22, bold: true, color: 'FFFFFF' });
    return s;
  };
  const chartBase = { catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, catAxisLabelFontSize: 11, valAxisLabelFontSize: 10, dataLabelFontFace: FONT, legendFontFace: FONT, valGridLine: { color: 'E6EBE7', size: 0.5 }, catAxisLineShow: false };

  // 1. Нүүр
  const s1 = pptx.addSlide();
  s1.background = { color: C.dark };
  s1.addShape(pptx.ShapeType.rect, { x: 0, y: 4.6, w: 13.33, h: 0.08, fill: { color: C.gold } });
  try {
    s1.addImage({ path: emblem, x: 0.8, y: 1.2, w: 1.5, h: 1.5 });
  } catch {}
  s1.addText(labName(), { x: 2.6, y: 1.25, w: 10, h: 0.6, fontFace: FONT, fontSize: 26, bold: true, color: 'FFFFFF' });
  s1.addText('Шинжилгээний үйл ажиллагааны тайлан', { x: 2.6, y: 1.9, w: 10, h: 0.5, fontFace: FONT, fontSize: 18, color: 'D6E7DB' });
  s1.addText(R.period.label, { x: 0.8, y: 3.2, w: 11.5, h: 1.0, fontFace: FONT, fontSize: 44, bold: true, color: C.gold });
  s1.addText(`${R.period.from.replace(/-/g, '.')} — ${R.period.to.replace(/-/g, '.')}`, { x: 0.8, y: 4.9, w: 11, h: 0.5, fontFace: FONT, fontSize: 16, color: 'D6E7DB' });

  // 2. Гол үзүүлэлтүүд
  const s2 = slide('Гол үзүүлэлтүүд');
  const kp = [
    ['Хүлээн авсан дээж', T.total, `Өмнөх үе: ${R.prev.total} (${change(T.total, R.prev.total)})`, C.dark],
    ['Хариу гарсан', T.released, `${T.releasedRate}% нь`, C.dark],
    ['Стандарт хангасан', T.pass, '', C.pass],
    ['Стандарт хангаагүй', T.fail, `${T.failRate}% (дүгнэгдсэнээс)`, C.fail],
    ['Харилцагч', T.clients, '', C.dark],
    ['Дундаж хугацаа', T.turnaround != null ? `${T.turnaround}` : '—', 'өдөр (хүлээн авснаас хариу хүртэл)', C.dark],
  ];
  kp.forEach(([label, val, sub, col], i) => {
    const x = 0.5 + (i % 3) * 4.15;
    const y = 1.1 + Math.floor(i / 3) * 2.85;
    s2.addShape(pptx.ShapeType.rect, { x, y, w: 3.95, h: 2.6, fill: { color: C.light }, line: { color: C.line, width: 1 } });
    s2.addShape(pptx.ShapeType.rect, { x, y, w: 3.95, h: 0.08, fill: { color: i === 3 ? C.fail : C.gold } });
    s2.addText(String(val), { x, y: y + 0.35, w: 3.95, h: 1.1, fontFace: FONT, fontSize: 48, bold: true, color: col, align: 'center' });
    s2.addText(label, { x, y: y + 1.45, w: 3.95, h: 0.45, fontFace: FONT, fontSize: 16, color: C.ink, align: 'center' });
    if (sub) s2.addText(sub, { x: x + 0.15, y: y + 1.9, w: 3.65, h: 0.5, fontFace: FONT, fontSize: 11, color: C.muted, align: 'center' });
  });

  // 3. Хугацааны хандлага
  const s3 = slide(`Хүлээн авсан ба хариу гарсан дээж — ${R.period.type === 'month' ? '7 хоногоор' : 'сараар'}`);
  s3.addChart(
    pptx.ChartType.bar,
    [
      { name: 'Хүлээн авсан', labels: R.trend.map((b) => b.label), values: R.trend.map((b) => b.total) },
      { name: 'Хариу гарсан', labels: R.trend.map((b) => b.label), values: R.trend.map((b) => b.released) },
    ],
    { ...chartBase, x: 0.5, y: 0.95, w: 12.3, h: 5.9, barGrouping: 'clustered', chartColors: [SERIES[0], SERIES[2]], showLegend: true, legendPos: 'b', showValue: true, dataLabelFontSize: 10, barGapWidthPct: 60 }
  );

  // 4. Улирлаар (жилийн тайланд)
  if (R.quarters) {
    const s4 = slide('Улирлаар');
    s4.addChart(
      pptx.ChartType.bar,
      [
        { name: 'Хүлээн авсан', labels: R.quarters.map((b) => b.label), values: R.quarters.map((b) => b.total) },
        { name: 'Хариу гарсан', labels: R.quarters.map((b) => b.label), values: R.quarters.map((b) => b.released) },
        { name: 'Стандарт хангаагүй', labels: R.quarters.map((b) => b.label), values: R.quarters.map((b) => b.fail) },
      ],
      { ...chartBase, x: 0.5, y: 0.95, w: 12.3, h: 5.9, barGrouping: 'clustered', chartColors: [SERIES[0], SERIES[2], SERIES[1]], showLegend: true, legendPos: 'b', showValue: true, dataLabelFontSize: 11 }
    );
  }

  // 5. Ангиллаар
  const s5 = slide('Дээжийн ангилал');
  s5.addChart(
    pptx.ChartType.bar,
    [{ name: 'Дээж', labels: R.byCategory.map((c) => c.key), values: R.byCategory.map((c) => c.total) }],
    { ...chartBase, x: 0.5, y: 0.95, w: 7.2, h: 5.9, barDir: 'bar', chartColors: [SERIES[0]], showValue: true, dataLabelFontSize: 11, catAxisOrientation: 'maxMin' }
  );
  s5.addTable(
    [
      ['Ангилал', 'Дээж', 'Хангаагүй'].map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: C.green } } })),
      ...R.byCategory.slice(0, 10).map((c) => [c.key, String(c.total), `${c.fail} (${c.failRate}%)`]),
    ],
    { x: 8.0, y: 1.05, w: 4.9, colW: [2.4, 1.0, 1.5], fontFace: FONT, fontSize: 12, border: { type: 'solid', color: C.line, pt: 0.75 }, fill: { color: 'FFFFFF' }, align: 'left', valign: 'middle', rowH: 0.42 }
  );

  // 6. Стандартын нийцэл
  const s6 = slide('Стандартын нийцэл');
  const judged = T.pass + T.fail;
  if (judged) {
    s6.addChart(pptx.ChartType.doughnut, [{ name: 'Стандарт', labels: ['Хангасан', 'Хангаагүй'], values: [T.pass, T.fail] }], {
      x: 0.6, y: 1.0, w: 6.0, h: 5.8, chartColors: [C.pass, C.fail], holeSize: 58, showPercent: true, showLegend: true, legendPos: 'b', legendFontFace: FONT, legendFontSize: 14, dataLabelColor: 'FFFFFF', dataLabelFontSize: 14, dataLabelFontFace: FONT,
    });
  } else {
    s6.addText('Энэ хугацаанд стандартын дүгнэлт оруулсан дээж алга.', { x: 0.6, y: 3.2, w: 6, h: 1, fontFace: FONT, fontSize: 16, color: C.muted, align: 'center' });
  }
  s6.addText(
    [
      { text: `Дүгнэгдсэн дээж: ${judged}\n`, options: { fontSize: 18, bold: true, color: C.ink } },
      { text: `Хангасан: ${T.pass}\n`, options: { fontSize: 16, color: C.pass } },
      { text: `Хангаагүй: ${T.fail} (${T.failRate}%)\n\n`, options: { fontSize: 16, color: C.fail } },
      ...(R.failedIndicators.length ? [{ text: 'Хамгийн их давтагдсан хангаагүй үзүүлэлт:\n', options: { fontSize: 14, bold: true, color: C.ink } }, ...R.failedIndicators.slice(0, 6).map((f) => ({ text: `• ${f.key} — ${f.n}\n`, options: { fontSize: 13, color: C.ink } }))] : []),
    ],
    { x: 7.0, y: 1.2, w: 5.8, h: 5.4, fontFace: FONT, valign: 'top' }
  );

  // 7. Шинжилгээний төрөл, харилцагчийн төрөл
  const s7 = slide('Шинжилгээний төрөл ба харилцагчийн төрөл');
  s7.addChart(pptx.ChartType.bar, [{ name: 'Тоо', labels: R.byAnalysis.map((a) => a.key), values: R.byAnalysis.map((a) => a.n) }], { ...chartBase, x: 0.5, y: 0.95, w: 7.6, h: 5.9, barDir: 'bar', chartColors: [SERIES[0]], showValue: true, dataLabelFontSize: 11, catAxisOrientation: 'maxMin', catAxisLabelFontSize: 10 });
  if (R.byKind.length)
    s7.addChart(pptx.ChartType.pie, [{ name: 'Төрөл', labels: R.byKind.map((k) => k.key), values: R.byKind.map((k) => k.n) }], { x: 8.4, y: 1.2, w: 4.5, h: 5.4, chartColors: [SERIES[0], SERIES[1], SERIES[2]], showPercent: true, showLegend: true, legendPos: 'b', legendFontFace: FONT, legendFontSize: 13, dataLabelColor: 'FFFFFF', dataLabelFontSize: 13, dataLabelFontFace: FONT });

  // 8. Топ харилцагчид
  const s8 = slide('Хамгийн их дээж өгсөн харилцагчид');
  s8.addTable(
    [
      ['№', 'Харилцагч', 'Төрөл', 'Дээж', 'Хариу гарсан', 'Хангаагүй'].map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: C.green } } })),
      ...R.topClients.map((c, i) => [String(i + 1), c.name, c.kind, String(c.n), String(c.released), String(c.fail)]),
    ],
    { x: 0.5, y: 1.0, w: 12.3, colW: [0.6, 6.7, 1.1, 1.2, 1.5, 1.2], fontFace: FONT, fontSize: 13, border: { type: 'solid', color: C.line, pt: 0.75 }, valign: 'middle', rowH: 0.48 }
  );

  // 9. Хангаагүй дээжүүд
  const s9 = slide(`Стандарт хангаагүй дээжүүд (${R.failedSamples.length})`);
  if (R.failedSamples.length) {
    s9.addTable(
      [
        ['Бүртгэлийн №', 'Харилцагч', 'Ангилал', 'Хангаагүй үзүүлэлт'].map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: C.green } } })),
        ...R.failedSamples.slice(0, 12).map((f) => [f.reg_no, f.client, f.category, f.failed || '—']),
      ],
      { x: 0.5, y: 1.0, w: 12.3, colW: [2.0, 5.2, 2.2, 2.9], fontFace: FONT, fontSize: 12, border: { type: 'solid', color: C.line, pt: 0.75 }, valign: 'middle', rowH: 0.42 }
    );
    if (R.failedSamples.length > 12) s9.addText(`… нийт ${R.failedSamples.length} дээж. Бүрэн жагсаалт Excel тайланд.`, { x: 0.5, y: 6.55, w: 12, h: 0.35, fontFace: FONT, fontSize: 12, color: C.muted });
  } else {
    s9.addText('Энэ хугацаанд стандарт хангаагүй дээж бүртгэгдээгүй.', { x: 0.5, y: 3.2, w: 12.3, h: 1, fontFace: FONT, fontSize: 18, color: C.muted, align: 'center' });
  }
  return pptx.write({ outputType: 'nodebuffer' });
}
