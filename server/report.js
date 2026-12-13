// "Итгэмжлэгдсэн лабораторийн сорилтын дүнгийн хуудас" — лабораторийн албан бланкийн загвараар PDF үүсгэнэ.
// Бланкны бичвэр, гарын үсэг зурагчид, лого/тамга/гарын үсгийн зургийг админ "Бланкны тохиргоо"-оос засна.
import PDFDocument from 'pdfkit';
import * as fontkit from 'fontkit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSetting, UPLOAD_DIR } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FONT_R = path.join(here, 'fonts', 'NotoSans-Regular.ttf');
const FONT_B = path.join(here, 'fonts', 'NotoSans-Bold.ttf');
const DEFAULT_IMAGES = { mnas: path.join(here, 'assets', 'mnas.jpg'), emblem: path.join(here, 'assets', 'emblem.jpg') };
export const IMAGE_KEYS = ['mnas', 'emblem', 'stamp', 'sig1', 'sig2', 'sig3', 'sig4', 'sig5'];

// ---- Бланкны анхдагч тохиргоо (лабораторийн одоогийн бланкаас) ----
export const DEFAULT_REPORT_SETTINGS = {
  orgLines: ['ХИЛ ХАМГААЛАХ ЕРӨНХИЙ ГАЗАР', 'ХИЛИЙН ЦЭРГИЙН ЛАБОРАТОРИ'],
  orgEnglish: ['(GENERAL AUTHORITY FOR BORDER PROTECION,', "BORDER TROOP'S LABORATORY)"],
  contactLines: [
    'Б.Доржийн гудамж, 4 дүгээр хороо Баянзүрх дүүрэг,',
    'Улаанбаатар хот, 13343, Утас 260984',
    'Цахим шуудан: border_pgb@bpo.gov.mn,',
    'Цахим хуудас: www.bpo.gov.mn',
  ],
  title: ['ИТГЭМЖЛЭГДСЭН ЛАБОРАТОРИЙН', 'СОРИЛТЫН ДҮНГИЙН ХУУДАС'],
  titleEnglish: '(Accredited laboratory test result sheet)',
  performedLabel: 'ШИНЖИЛГЭЭ ХИЙСЭН:',
  reviewedLabel: 'ХЯНАСАН:',
  signers: [
    { group: 'performed', position: 'ХИМИЙН ШИНЖЭЭЧ,', rank: 'АХМАД', name: 'О.ДАВААСАМБУУ', sig: 'sig1' },
    { group: 'performed', position: 'МИКРОБИОЛОГИЙН ШИНЖЭЭЧ,', rank: 'АХЛАХ ДЭСЛЭГЧ', name: 'Т.ЛХАГВАДУЛАМ', sig: 'sig2' },
    { group: 'reviewed', position: 'ХЯНАЛТЫН АХЛАХ ШИНЖЭЭЧ,', rank: 'АХЛАХ ДЭСЛЭГЧ', name: 'Б.СҮХБОЛД', sig: 'sig3' },
  ],
  footer: ['Энэхүү сорилтын дүнгийн хуудас нь зөвхөн тухайн дээжид хамаарна.', 'Сорилтын дүнгийн хуудсыг хувилж, олшруулахыг хориглоно.'],
  stampOnReleased: true, // тамга, гарын үсгийг зөвхөн "Хариу гарсан" дээжид тавина
};
export const reportSettings = () => ({ ...DEFAULT_REPORT_SETTINGS, ...(getSetting('report') || {}) });

/** Оруулсан зураг (data/uploads/<key>.png|jpg), байхгүй бол анхдагч */
export function imagePath(key) {
  for (const ext of ['png', 'jpg']) {
    const p = path.join(UPLOAD_DIR, `${key}.${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return DEFAULT_IMAGES[key] || null;
}
const isUploaded = (p) => Boolean(p) && p.startsWith(UPLOAD_DIR);

// ---- Фонтод байхгүй тэмдэгтийг хөрвүүлэх ----
const FONT_CHECK = fontkit.openSync(FONT_R);
const FALLBACK = { '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~', '✓': '+', '✕': 'x', '✗': 'x', '⩽': '<=', '⩾': '>=' };
function safeText(v) {
  let out = '';
  for (const ch of String(v ?? '')) {
    const cp = ch.codePointAt(0);
    out += cp < 32 || FONT_CHECK.hasGlyphForCodePoint(cp) ? ch : FALLBACK[ch] ?? '?'; // мөр шилжүүлэх г.м. хэвээр
  }
  return out;
}

const dot = (d) => (d ? String(d).slice(0, 10).replace(/-/g, '.') : '');

export function writeResultPdf(stream, sample, results, { preview = false } = {}) {
  const S = reportSettings();
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 36, bottom: 56, left: 50, right: 50 },
    bufferPages: true,
    info: { Title: `Сорилтын дүнгийн хуудас ${sample.reg_no}`, Author: (S.orgLines || []).join(' ') },
  });
  doc.registerFont('R', FONT_R);
  doc.registerFont('B', FONT_B);
  const origText = doc.text.bind(doc);
  doc.text = (t, ...rest) => origText(typeof t === 'string' ? safeText(t) : t, ...rest);
  const origH = doc.heightOfString.bind(doc);
  doc.heightOfString = (t, ...rest) => origH(typeof t === 'string' ? safeText(t) : t, ...rest);
  doc.pipe(stream);

  const L = doc.page.margins.left;
  const W = doc.page.width - L - doc.page.margins.right;
  const BOTTOM = () => doc.page.height - 76; // хөлийн зай
  const released = sample.status === 'Хариу гарсан';
  const showSeal = released || !S.stampOnReleased;
  const ink = '#000000';
  doc.lineWidth(0.7).strokeColor(ink).fillColor(ink);

  // ======== Толгой (бланк) ========
  const top = doc.page.margins.top;
  const logoW = 66;
  const mnas = imagePath('mnas');
  const emblem = imagePath('emblem');
  try {
    if (mnas) doc.image(mnas, L, top + 4, { fit: [logoW, 78] });
  } catch {}
  try {
    if (emblem) doc.image(emblem, L + W - logoW, top + 4, { fit: [logoW, 74] });
  } catch {}
  const cx = L + logoW + 8;
  const cw = W - 2 * (logoW + 8);
  doc.y = top;
  doc.font('B').fontSize(11);
  for (const line of S.orgLines || []) doc.text(line, cx, doc.y, { width: cw, align: 'center' });
  doc.font('R').fontSize(10);
  for (const line of [...(S.orgEnglish || []), ...(S.contactLines || [])]) doc.text(line, cx, doc.y, { width: cw, align: 'center' });
  doc.y = Math.max(doc.y, top + 86) + 8;

  doc.font('B').fontSize(11);
  for (const line of S.title || []) doc.text(line, L, doc.y, { width: W, align: 'center' });
  doc.font('R').fontSize(10).text(S.titleEnglish || '', L, doc.y, { width: W, align: 'center' });
  doc.moveDown(0.7);

  // ======== Захиалагч + огноо ========
  const lineY = doc.y;
  const reportDate = dot(sample.test_end_date || sample.result_date);
  doc.font('R').fontSize(9.5).text(`Захиалагчийн нэр: (Customer's name) “${sample.client_name || ''}”`, L, lineY, { width: W - 90 });
  const afterName = doc.y;
  doc.text(reportDate, L + W - 90, lineY, { width: 90, align: 'right' });
  doc.y = Math.max(afterName, lineY + 14) + 3;

  // ======== Хүснэгтийн туслах ========
  const cellPad = 3.5;
  const drawCell = (x, y, w, h, text, { bold = false, align = 'center', size = 9 } = {}) => {
    doc.rect(x, y, w, h).stroke();
    doc.font(bold ? 'B' : 'R').fontSize(size);
    const th = doc.heightOfString(text, { width: w - cellPad * 2, align });
    doc.text(text, x + cellPad, y + Math.max(cellPad, (h - th) / 2), { width: w - cellPad * 2, align });
  };
  const rowHeight = (cells, widths, size = 9, min = 20) =>
    Math.max(min, ...cells.map((t, i) => doc.font('R').fontSize(size).heightOfString(String(t), { width: widths[i] - cellPad * 2 }) + cellPad * 2 + 2));

  // ======== Хүснэгт 1: дээжийн мэдээлэл ========
  const w4 = [W / 4, W / 4, W / 4, W / 4];
  const t1 = [
    [
      ['ДБД\n(registration number of sample)', 'Дээжийн нэр\n(Name of sample)', 'Тоо хэмжээ, нэгж\n(Quantity of the sample)', 'Бүтээгдэхүүн үйлдвэрлэсэн улс\n(Country of origin of the product)'],
      [sample.reg_no, sample.name || '', sample.test_qty || sample.model_qty || '', sample.origin_country || ''],
    ],
    [
      ['Шинжээчийн код\n(Analyst code)', 'Шинжилгээ эхэлсэн\nон, сар, өдөр\n(The start date of the test)', 'Шинжилгээ дууссан\nон, сар, өдөр\n(Date of test was completed)', 'Бүтээгдэхүүний хугацаа\n(date of product)'],
      [sample.analyst_code || '', dot(sample.test_start_date || sample.received_date), dot(sample.test_end_date || sample.result_date), String(sample.production_expiry || '').trim().replace(/\s+/g, '\n')],
    ],
  ];
  for (const [head, vals] of t1) {
    let y = doc.y;
    let h = rowHeight(head, w4, 9, 26);
    let x = L;
    head.forEach((t, k) => (drawCell(x, y, w4[k], h, t), (x += w4[k])));
    y += h;
    h = rowHeight(vals, w4, 9.5, 20);
    x = L;
    vals.forEach((t, k) => (drawCell(x, y, w4[k], h, String(t), { size: 9.5 }), (x += w4[k])));
    doc.y = y + h;
  }
  doc.y += 12;

  // ======== Хүснэгт 2: үзүүлэлтүүд ========
  const w2 = [W * 0.24, W * 0.3, W * 0.24, W * 0.22];
  const head2 = ['Шинжилгээний аргын стандарт', 'Шинжилгээний үзүүлэлт', 'Стандартад заагдсан зөвшөөрөгдөх дээд хэмжээ', 'Шинжилгээний үр дүн'];
  const drawHead2 = () => {
    const y = doc.y;
    const h = rowHeight(head2, w2, 9, 30);
    let x = L;
    head2.forEach((t, k) => (drawCell(x, y, w2[k], h, t), (x += w2[k])));
    doc.y = y + h;
  };
  const indicatorText = (r) => {
    const ind = String(r.indicator || '');
    return r.unit && !ind.includes(r.unit) ? `${ind}, ${r.unit}` : ind;
  };
  const rows = results.length
    ? results.map((r) => ({ method: r.method || '', ind: indicatorText(r), norm: r.norm || '', val: r.value ?? '' }))
    : [
        {
          method: '',
          ind: 'Үзүүлэлт тус бүрийн хариу оруулаагүй',
          norm: '',
          val: sample.compliance === 'pass' ? 'Стандарт шаардлага хангасан' : sample.compliance === 'fail' ? 'Стандарт шаардлага хангаагүй' : '',
        },
      ];
  drawHead2();
  // Ижил аргын стандарттай дараалсан мөрүүдийг нэгтгэж (rowspan) зурна
  let i = 0;
  while (i < rows.length) {
    let j = i;
    while (j + 1 < rows.length && rows[i].method && rows[j + 1].method === rows[i].method) j++;
    const group = rows.slice(i, j + 1);
    const hs = group.map((r) => rowHeight(['', r.ind, r.norm, String(r.val)], w2, 9, 15));
    const total = hs.reduce((a, b) => a + b, 0);
    if (doc.y + total > BOTTOM()) {
      doc.addPage();
      drawHead2();
    }
    const y0 = doc.y;
    drawCell(L, y0, w2[0], total, group[0].method, { align: 'left' });
    let y = y0;
    group.forEach((r, k) => {
      let x = L + w2[0];
      drawCell(x, y, w2[1], hs[k], r.ind, { align: 'left' });
      x += w2[1];
      drawCell(x, y, w2[2], hs[k], r.norm);
      x += w2[2];
      drawCell(x, y, w2[3], hs[k], String(r.val));
      y += hs[k];
    });
    doc.y = y;
    i = j + 1;
  }
  if (sample.conclusion) {
    doc.moveDown(0.6);
    doc.font('B').fontSize(9.5).text('Дүгнэлт: ', L, doc.y, { continued: true }).font('R').text(sample.conclusion, { width: W });
  }

  // ======== Гарын үсэг ========
  const signers = (S.signers || []).filter((s) => s && (s.name || s.position));
  const groups = [
    ['performed', S.performedLabel],
    ['reviewed', S.reviewedLabel],
  ];
  const nGroups = groups.filter(([g]) => signers.some((s) => (s.group || 'performed') === g)).length;
  doc.font('R').fontSize(9.5);
  const lh = doc.currentLineHeight(true);
  const blockH = nGroups * lh * 1.8 + signers.length * lh * 2 + Math.max(0, signers.length - nGroups) * lh * 0.45;
  doc.y += 20;
  if (doc.y + blockH > BOTTOM()) {
    doc.addPage();
    doc.y = doc.page.margins.top + 20;
  }
  const sx = L + 100; // албан тушаал, цол
  const nameX = L + 330; // нэр
  const sigX = L + 185; // гарын үсгийн зураг
  let reviewerY = null;
  doc.font('R').fontSize(9.5);
  for (const [g, label] of groups) {
    const list = signers.filter((s) => (s.group || 'performed') === g);
    if (!list.length) continue;
    doc.text(label || '', sx, doc.y, { width: 300 });
    list.forEach((s, k) => {
      if (k > 0) doc.moveDown(0.45);
      const y1 = doc.y;
      doc.text(s.position || '', sx, y1, { width: 230 });
      const y2 = doc.y;
      doc.text(s.rank || '', sx, y2, { width: 120 });
      doc.text(s.name || '', nameX, y2, { width: W - (nameX - L) });
      if (showSeal && s.sig) {
        const p = imagePath(s.sig);
        if (isUploaded(p)) {
          try {
            doc.image(p, sigX, y2 - 20, { fit: [130, 38] });
          } catch {}
        }
      }
      if (g === 'reviewed' && reviewerY === null) reviewerY = y2;
      doc.y = y2 + 14;
    });
    doc.moveDown(0.8);
  }
  // Тамга: зөвхөн админ оруулсан, баталгаажсан ("Хариу гарсан") үед, хянасан хүний хэсэгт
  if (showSeal) {
    const stamp = imagePath('stamp');
    if (isUploaded(stamp)) {
      const sy = (reviewerY ?? doc.y - 40) - 60;
      try {
        doc.save().opacity(0.9).image(stamp, sigX + 20, sy, { fit: [115, 115] }).restore();
      } catch {}
    }
  }

  // ======== Хөл (хуудас бүрт) ========
  const range = doc.bufferedPageRange();
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    if (preview) {
      // Жишээ баримтыг жинхэнэтэй андуурахгүйн тулд усан тэмдэг
      doc.save().rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] }).opacity(0.12).font('B').fontSize(110).fillColor('#a82727')
        .text('ЖИШЭЭ', 0, doc.page.height / 2 - 60, { width: doc.page.width, align: 'center', lineBreak: false }).restore();
      doc.fillColor(ink).opacity(1);
    }
    const oldB = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const fy = doc.page.height - 66;
    doc.font('R').fontSize(9.5).fillColor(ink);
    let y = fy;
    for (const line of S.footer || []) {
      doc.text(line, L, y, { width: W, align: 'center', lineBreak: false });
      y += 13;
    }
    if (range.count > 1) doc.fontSize(8).text(`${p - range.start + 1}/${range.count}`, L, y + 2, { width: W, align: 'right', lineBreak: false });
    doc.page.margins.bottom = oldB;
  }
  doc.end();
}
