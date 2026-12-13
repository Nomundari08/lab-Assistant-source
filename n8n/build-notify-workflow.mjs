// n8n "Лаб мэдэгдэл" workflow үүсгэгч: node n8n/build-notify-workflow.mjs → n8n/lab-notify.workflow.json
//
// Хоёр гараатай (trigger) нэг workflow:
//  A) Лаб сервер → Webhook (lab-notify) → мөр бэлдэх → Google Sheet-д мөр нэмэх (Төлөв: Хүлээгдэж буй)
//  B) Google Sheets Trigger (шинэ мөр, минут тутам) → шалгах → Gmail илгээх → тухайн мөрийн Төлөв-ийг шинэчлэх
//
// Sheet-д гараар мөр нэмбэл ч (Хүлээн авагч, Гарчиг, Агуулга бөглөөд) имэйл явна.
// GSHEET_URL орчны хувьсагчаар Sheet-ийн холбоос өгч болно; үгүй бол n8n дээр жагсаалтаас сонгоно.
import fs from 'node:fs';
import crypto from 'node:crypto';

const uid = () => crypto.randomUUID();
const B = "$('Webhook').item.json.body";
const ROW = "$('Google Sheets Trigger').item.json";

const secretCred = { httpHeaderAuth: { id: 'labSharedSecret01', name: 'Lab shared secret' } };
const gmailCred = { gmailOAuth2: { id: process.env.N8N_GMAIL_CRED_ID || 'labGmailOAuth001', name: process.env.N8N_GMAIL_CRED_NAME || 'Gmail account' } };
const sheetsCredOverride = process.env.N8N_SHEETS_CRED_ID ? { googleSheetsOAuth2Api: { id: process.env.N8N_SHEETS_CRED_ID, name: process.env.N8N_SHEETS_CRED_NAME || 'Google Sheets account' } } : null;
let sheetsCred = { googleSheetsOAuth2Api: { id: 'labGSheetsOAuth01', name: 'Google Sheets account' } };
if (sheetsCredOverride) sheetsCred = sheetsCredOverride;
const sheetsTriggerCred = {
  googleSheetsTriggerOAuth2Api: { id: process.env.N8N_SHEETS_TRIGGER_CRED_ID || 'labGSheetsTrig001', name: process.env.N8N_SHEETS_TRIGGER_CRED_NAME || 'Google Sheets Trigger account' },
};

// GSHEET_ID (Sheet-ийн ID) / GSHEET_URL, GSHEET_GID (хуудасны gid, анхдагч 0)
const doc = () =>
  process.env.GSHEET_ID
    ? { __rl: true, mode: 'id', value: process.env.GSHEET_ID }
    : { __rl: true, mode: process.env.GSHEET_URL ? 'url' : 'list', value: process.env.GSHEET_URL || '' };
const firstSheet = () => ({ __rl: true, mode: 'id', value: process.env.GSHEET_GID || '0' });

// Sheet-ийн баганууд (эхний бичлэгээр гарчгийн мөр автоматаар үүснэ)
const COLUMNS = ['Огноо', 'Төрөл', 'Хүлээн авагч', 'Гарчиг', 'Харилцагч', 'Илгээгч', 'Дээж', 'Дүгнэлт', 'Агуулга', 'Холбоос', 'Төлөв'];

// Имэйлийн HTML: Sheet-ийн мөрөөс ($json) бүтээнэ, өгөгдлийг HTML-escape хийнэ
const escFn = `(s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])`;
const html = `={{ (() => { const e = ${escFn}; const r = $json;
const isResult = r['Төрөл'] === 'Хариу гарсан';
const intro = isResult
  ? '<p><b>' + e(r['Харилцагч']) + '</b> танаа,</p><p>Таны өгсөн дээжийн <b>шинжилгээний хариу гарлаа</b>.</p>'
  : (r['Илгээгч'] ? '<p><b>' + e(r['Илгээгч']) + '</b> танд мессеж бичлээ:</p>' : '');
const v = r['Дүгнэлт'];
const verdict = v ? '<p style="margin:10px 0;padding:10px 14px;border-radius:12px;font-weight:bold;background:' + (v === 'Хангасан' ? '#e6f7ea;color:#0f7a28">✓ Стандарт шаардлага хангасан' : v === 'Хангаагүй' ? '#fdeaea;color:#a82727">✕ Стандарт шаардлага хангаагүй' : '#eef6f0;color:#4f5f82">' + e(v)) + '</p>' : '';
const sample = r['Дээж'] ? '<p style="margin:0 0 8px;font-size:12px;color:#14532d">Дээж: ' + e(r['Дээж']) + '</p>' : '';
const body = r['Агуулга'] ? '<div style="background:#eef6f0;border-radius:12px;padding:12px 14px;white-space:pre-wrap;line-height:1.5">' + e(r['Агуулга']) + '</div>' : '';
const link = r['Холбоос'] ? '<p style="margin:20px 0 0"><a href="' + e(r['Холбоос']) + '" style="background:#c9a227;color:#18221d;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:bold">' + (isResult ? 'Хариугаа харах' : 'Сайтад нэвтэрч хариу бичих') + '</a></p>' : '';
return '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18221d">'
 + '<div style="background:#0f3d1e;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;border-bottom:3px solid #c9a227;font-weight:bold;font-size:16px">Хилийн цэргийн лаборатори</div>'
 + '<div style="border:1px solid #dfe6e1;border-top:0;padding:20px;border-radius:0 0 10px 10px">'
 + intro + sample + verdict + body + link
 + '<p style="margin:20px 0 0;font-size:11px;color:#8b93a7">Энэ имэйл автоматаар илгээгдсэн.</p>'
 + '</div></div>'; })() }}`;

const s = (name, value) => ({ id: uid(), name, value, type: 'string' });
const col = (id) => ({ id, displayName: id, required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true });

// Мөрийн Төлөв-ийг шинэчлэх. Sheets Trigger (rowAdded) row_number өгдөггүй тул "Огноо" (мс хүртэл, давтагдашгүй)-оор олно.
const updateStatus = (name, y, statusExpr) => ({
  id: uid(), name, type: 'n8n-nodes-base.googleSheets', typeVersion: 4.7, position: [1340, y],
  retryOnFail: true, maxTries: 3, waitBetweenTries: 2000,
  parameters: {
    resource: 'sheet',
    operation: 'update',
    documentId: doc(),
    sheetName: firstSheet(),
    columns: {
      mappingMode: 'defineBelow',
      value: { 'Огноо': `={{ ${ROW}['Огноо'] }}`, 'Төлөв': statusExpr },
      matchingColumns: ['Огноо'],
      schema: [col('Огноо'), col('Төлөв')],
    },
    options: { cellFormat: 'RAW' },
  },
  credentials: sheetsCred,
});

// Огноогүй (гараар нэмсэн) мөрийн төлөвийг шинэчлэхгүй — буруу мөр шинэчлэгдэхээс сэргийлнэ
const hasDate = (name, y) => ({
  id: uid(), name, type: 'n8n-nodes-base.if', typeVersion: 2, position: [1060, y],
  parameters: {
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
      conditions: [{ id: uid(), leftValue: `={{ ${ROW}['Огноо'] }}`, rightValue: '', operator: { type: 'string', operation: 'notEmpty', singleValue: true } }],
      combinator: 'and',
    },
    options: {},
  },
});

const nodes = [
  // ---------- A) Лаб сервер → Sheet ----------
  {
    id: uid(), name: 'Webhook', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], webhookId: uid(),
    // Лаб серверийг хүлээлгэхгүйн тулд шууд 200 буцаана
    parameters: { httpMethod: 'POST', path: 'lab-notify', authentication: 'headerAuth', responseMode: 'onReceived', options: {} },
    credentials: secretCred,
  },
  {
    id: uid(), name: 'Мөр бэлдэх', type: 'n8n-nodes-base.set', typeVersion: 3.4, position: [240, 0],
    parameters: {
      mode: 'manual',
      includeOtherFields: false,
      assignments: {
        assignments: [
          s('Огноо', `={{ $now.setZone('Asia/Ulaanbaatar').toFormat('yyyy-MM-dd HH:mm:ss.SSS') }}`), // мөрийг олох түлхүүр
          s('Төрөл', `={{ ${B}.type === 'result' ? 'Хариу гарсан' : 'Мессеж' }}`),
          s('Хүлээн авагч', `={{ (${B}.to || []).join(', ') }}`),
          s('Гарчиг', `={{ ${B}.subject || '' }}`),
          s('Харилцагч', `={{ ${B}.clientName || '' }}`),
          s('Илгээгч', `={{ ${B}.fromName || '' }}`),
          s('Дээж', `={{ ${B}.sampleRef || '' }}`),
          s('Дүгнэлт', `={{ ${B}.compliance === 'pass' ? 'Хангасан' : ${B}.compliance === 'fail' ? 'Хангаагүй' : '' }}`),
          s('Агуулга', `={{ ${B}.body || '' }}`),
          s('Холбоос', `={{ ${B}.link || '' }}`),
          s('Төлөв', 'Хүлээгдэж буй'),
        ],
      },
      options: {},
    },
  },
  {
    id: uid(), name: 'Sheet-д мөр нэмэх', type: 'n8n-nodes-base.googleSheets', typeVersion: 4.7, position: [480, 0],
    retryOnFail: true, maxTries: 3, waitBetweenTries: 2000,
    parameters: {
      resource: 'sheet',
      operation: 'append',
      documentId: doc(),
      sheetName: firstSheet(),
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] },
      options: { handlingExtraData: 'insertInNewColumn', cellFormat: 'RAW' },
    },
    credentials: sheetsCred,
  },

  // ---------- B) Google Sheets Trigger → Gmail ----------
  {
    id: uid(), name: 'Google Sheets Trigger', type: 'n8n-nodes-base.googleSheetsTrigger', typeVersion: 1, position: [0, 320],
    parameters: {
      authentication: 'triggerOAuth2',
      pollTimes: { item: [{ mode: 'everyMinute' }] },
      documentId: doc(),
      sheetName: firstSheet(),
      event: 'rowAdded',
      options: {},
    },
    credentials: sheetsTriggerCred,
  },
  {
    id: uid(), name: 'Илгээх үү?', type: 'n8n-nodes-base.if', typeVersion: 2, position: [360, 320],
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [
          { id: uid(), leftValue: "={{ $json['Хүлээн авагч'] }}", rightValue: '', operator: { type: 'string', operation: 'notEmpty', singleValue: true } },
          // Зөвхөн Төлөв хоосон эсвэл "Хүлээгдэж буй" мөрийг илгээнэ (бусад workflow-ийн бүртгэлийн мөрийг дахин илгээхгүй)
          { id: uid(), leftValue: "={{ ['', 'Хүлээгдэж буй'].includes(String($json['Төлөв'] ?? '').trim()) }}", rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } },
        ],
        combinator: 'and',
      },
      options: {},
    },
  },
  {
    id: uid(), name: 'Gmail илгээх', type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [700, 300],
    onError: 'continueErrorOutput',
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: "={{ $json['Хүлээн авагч'] }}",
      subject: "={{ $json['Гарчиг'] || 'Хилийн цэргийн лаборатори мэдэгдэл' }}",
      emailType: 'html',
      message: html,
      options: { appendAttribution: false, senderName: 'Хилийн цэргийн лаборатори' },
    },
    credentials: gmailCred,
  },
  hasDate('Огноотой юу?', 220),
  hasDate('Огноотой юу? (алдаа)', 440),
  updateStatus('Төлөв: Илгээсэн', 220, `={{ 'Илгээсэн ' + $now.setZone('Asia/Ulaanbaatar').toFormat('yyyy-MM-dd HH:mm') }}`),
  updateStatus('Төлөв: Алдаа', 440, `={{ 'Алдаа: ' + ($json.error?.message || $json.error || 'тодорхойгүй') }}`),
];

const main = (to) => ({ main: [[{ node: to, type: 'main', index: 0 }]] });
const connections = {
  Webhook: main('Мөр бэлдэх'),
  'Мөр бэлдэх': main('Sheet-д мөр нэмэх'),
  'Google Sheets Trigger': main('Илгээх үү?'),
  'Илгээх үү?': { main: [[{ node: 'Gmail илгээх', type: 'main', index: 0 }], []] },
  'Gmail илгээх': { main: [[{ node: 'Огноотой юу?', type: 'main', index: 0 }], [{ node: 'Огноотой юу? (алдаа)', type: 'main', index: 0 }]] },
  'Огноотой юу?': { main: [[{ node: 'Төлөв: Илгээсэн', type: 'main', index: 0 }], []] },
  'Огноотой юу? (алдаа)': { main: [[{ node: 'Төлөв: Алдаа', type: 'main', index: 0 }], []] },
};

const workflow = { id: 'labNotifyFlow001', name: 'Лаб мэдэгдэл (Google Sheets → Gmail)', nodes, connections, settings: { executionOrder: 'v1' }, pinData: {}, active: false };
const out = new URL('./lab-notify.workflow.json', import.meta.url);
fs.writeFileSync(out, JSON.stringify(workflow, null, 2));
console.log('Бичлээ:', decodeURIComponent(out.pathname), '| баганууд:', COLUMNS.join(', '));
