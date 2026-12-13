// n8n "Шинжилгээний хариу мэдэгдэл" workflow үүсгэгч:
//   node --env-file=n8n/notify.env n8n/build-results-workflow.mjs  →  n8n/lab-results.workflow.json
//
// 5 минут тутам:
//   ААНБ хуудас унших (Google Sheets API) → лаб сервер синк (/api/n8n/sheet-sync)
//   → харилцагч тус бүрийн имэйл → Gmail → илгээснийг тэмдэглэх (/api/n8n/notify-ack)
//   → "Лаб мэдэгдлийн бүртгэл" хуудсанд мөр нэмэх (Төлөв: Илгээсэн / Алдаа)
// Имэйлд: сайтын нэр, хаяг, нэвтрэх нэр, код, дээжүүдийн хариу.
import fs from 'node:fs';
import crypto from 'node:crypto';

const uid = () => crypto.randomUUID();
const GSHEET_ID = process.env.GSHEET_ID;
const SOURCE_SHEET = process.env.RESULTS_SHEET_NAME || 'ААНБ 01 сар';
// Хуудас бүрт тусдаа workflow: ААНБ → labResultsFlow01, ХЦА → labResultsFlow02
const WORKFLOW_ID = process.env.RESULTS_WORKFLOW_ID || 'labResultsFlow01';
const OUT_FILE = process.env.RESULTS_OUT || (WORKFLOW_ID === 'labResultsFlow01' ? 'lab-results.workflow.json' : `lab-results-${WORKFLOW_ID}.workflow.json`);
const LOG_GID = process.env.GSHEET_GID || '0'; // "Лаб мэдэгдлийн бүртгэл"
const LAB = (process.env.LAB_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const SITE_NAME = process.env.SITE_NAME || 'Хилийн цэргийн лаборатори';
if (!GSHEET_ID) throw new Error('GSHEET_ID шаардлагатай (n8n/notify.env)');

const secretCred = { httpHeaderAuth: { id: 'labSharedSecret01', name: 'Lab shared secret' } };
const gmailCred = { gmailOAuth2: { id: process.env.N8N_GMAIL_CRED_ID || 'labGmailOAuth001', name: process.env.N8N_GMAIL_CRED_NAME || 'Gmail account' } };
const sheetsCred = { googleSheetsOAuth2Api: { id: process.env.N8N_SHEETS_CRED_ID || 'labGSheetsOAuth01', name: process.env.N8N_SHEETS_CRED_NAME || 'Google Sheets account' } };

const ITEM = "$('Имэйл тус бүр').item.json";
const s = (name, value) => ({ id: uid(), name, value, type: 'string' });

const labPost = (name, x, path, jsonBody) => ({
  id: uid(), name, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [x, 0],
  parameters: {
    method: 'POST',
    url: `${LAB}${path}`,
    authentication: 'genericCredentialType',
    genericAuthType: 'httpHeaderAuth',
    sendBody: true,
    specifyBody: 'json',
    jsonBody,
    options: { timeout: 120000 },
  },
  credentials: secretCred,
});

const logRow = (name, y, status) => ({
  id: uid(), name, type: 'n8n-nodes-base.set', typeVersion: 3.4, position: [1560, y],
  parameters: {
    mode: 'manual',
    includeOtherFields: false,
    assignments: {
      assignments: [
        s('Огноо', `={{ $now.setZone('Asia/Ulaanbaatar').toFormat('yyyy-MM-dd HH:mm:ss.SSS') }}`),
        s('Төрөл', 'Хариу гарсан'),
        s('Хүлээн авагч', `={{ ${ITEM}.to }}`),
        s('Гарчиг', `={{ ${ITEM}.subject }}`),
        s('Харилцагч', `={{ ${ITEM}.clientName }}`),
        s('Илгээгч', `Систем (${SOURCE_SHEET})`),
        s('Дээж', `={{ ${ITEM}.samples }}`),
        s('Дүгнэлт', `={{ ${ITEM}.verdict }}`),
        s('Агуулга', `={{ 'Нэвтрэх нэр: ' + ${ITEM}.username + (${ITEM}.test ? ' (туршилт, жинхэнэ хүлээн авагч: ' + ${ITEM}.realTo + ')' : '') }}`),
        s('Холбоос', ''),
        // "Лаб мэдэгдэл" workflow зөвхөн Төлөв хоосон / "Хүлээгдэж буй" мөрөнд имэйл илгээдэг тул энэ мөр дахин илгээгдэхгүй
        s('Төлөв', status),
      ],
    },
    options: {},
  },
});

const logAppend = (name, y) => ({
  id: uid(), name, type: 'n8n-nodes-base.googleSheets', typeVersion: 4.7, position: [1800, y],
  retryOnFail: true, maxTries: 3, waitBetweenTries: 2000,
  parameters: {
    resource: 'sheet',
    operation: 'append',
    documentId: { __rl: true, mode: 'id', value: GSHEET_ID },
    sheetName: { __rl: true, mode: 'id', value: LOG_GID },
    columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] },
    options: { handlingExtraData: 'insertInNewColumn', cellFormat: 'RAW' },
  },
  credentials: sheetsCred,
});

const nodes = [
  {
    id: uid(), name: '5 минут тутам', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0],
    parameters: { rule: { interval: [{ field: 'minutes', minutesInterval: 5 }] } },
  },
  {
    id: uid(), name: `${SOURCE_SHEET} унших`, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [240, 0],
    retryOnFail: true, maxTries: 3, waitBetweenTries: 2000,
    parameters: {
      method: 'GET',
      url: `https://sheets.googleapis.com/v4/spreadsheets/${GSHEET_ID}/values/${encodeURIComponent(`'${SOURCE_SHEET}'!A1:AZ5000`)}`,
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'googleSheetsOAuth2Api',
      options: {},
    },
    credentials: sheetsCred,
  },
  labPost('Лаб сервер: синк', 480, '/api/n8n/sheet-sync', `={{ JSON.stringify({ sheet: ${JSON.stringify(SOURCE_SHEET)}, values: $json.values || [] }) }}`),
  {
    id: uid(), name: 'Имэйл тус бүр', type: 'n8n-nodes-base.splitOut', typeVersion: 1, position: [720, 0],
    parameters: { fieldToSplitOut: 'emails', options: {} },
  },
  {
    id: uid(), name: 'Gmail илгээх', type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [960, 0],
    onError: 'continueErrorOutput',
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: '={{ $json.to }}',
      subject: '={{ $json.subject }}',
      emailType: 'html',
      message: '={{ $json.html }}',
      options: { appendAttribution: false, senderName: SITE_NAME },
    },
    credentials: gmailCred,
  },
  { ...labPost('Илгээснийг тэмдэглэх', 1200, '/api/n8n/notify-ack', `={{ JSON.stringify({ sampleIds: ${ITEM}.sampleIds }) }}`), position: [1200, -120] },
  logRow('Бүртгэлийн мөр', -120, 'Илгээсэн'),
  logRow('Бүртгэлийн мөр (алдаа)', 140, `={{ 'Алдаа: ' + ($json.error?.message || $json.error || 'тодорхойгүй') }}`),
  logAppend('Мэдэгдлийн бүртгэлд нэмэх', -120),
  logAppend('Мэдэгдлийн бүртгэлд нэмэх (алдаа)', 140),
];

const main = (to) => ({ main: [[{ node: to, type: 'main', index: 0 }]] });
const connections = {
  '5 минут тутам': main(`${SOURCE_SHEET} унших`),
  [`${SOURCE_SHEET} унших`]: main('Лаб сервер: синк'),
  'Лаб сервер: синк': main('Имэйл тус бүр'),
  'Имэйл тус бүр': main('Gmail илгээх'),
  'Gmail илгээх': { main: [[{ node: 'Илгээснийг тэмдэглэх', type: 'main', index: 0 }], [{ node: 'Бүртгэлийн мөр (алдаа)', type: 'main', index: 0 }]] },
  'Илгээснийг тэмдэглэх': main('Бүртгэлийн мөр'),
  'Бүртгэлийн мөр': main('Мэдэгдлийн бүртгэлд нэмэх'),
  'Бүртгэлийн мөр (алдаа)': main('Мэдэгдлийн бүртгэлд нэмэх (алдаа)'),
};

const workflow = { id: WORKFLOW_ID, name: `Шинжилгээний хариу мэдэгдэл (${SOURCE_SHEET} → Gmail)`, nodes, connections, settings: { executionOrder: 'v1' }, pinData: {}, active: false };
const out = new URL(`./${OUT_FILE}`, import.meta.url);
fs.writeFileSync(out, JSON.stringify(workflow, null, 2));
console.log('Бичлээ:', decodeURIComponent(out.pathname));
