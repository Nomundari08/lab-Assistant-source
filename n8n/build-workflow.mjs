// n8n workflow JSON үүсгэгч: node n8n/build-workflow.mjs  →  n8n/lab-chatbot.workflow.json
// Prompt-ыг энд засаад дахин ажиллуулж, n8n-д дахин импортолно.
import fs from 'node:fs';
import crypto from 'node:crypto';

const uid = () => crypto.randomUUID();
const W = "$('Webhook').item.json.body";

const STANDARD_RULES = `
Стандарт ба ерөнхий мэдлэгийн асуулт:
- Та хүнсний аюулгүй байдал, ундны ус, эрүүл ахуй, микробиологи/химийн шинжилгээний арга, дээж авах журам зэрэг лабораторийн чиглэлийн ерөнхий асуултад ч хариулж болно. Лабораторитой огт хамааралгүй сэдвээс эелдгээр татгалз.
- Стандартын талаар асуувал, эсвэл хариундаа стандартыг дурдах бол ЗААВАЛ "search_standards" хэрэгслээр Монгол Улсын стандартын каталогоос (estandard.gov.mn) хайж, олдсон стандартын бүтэн тэмдэглэгээ (жишээ: MNS 0900:2018) болон нэрийг эшил. Нэг удаа олдохгүй бол өөр түлхүүр үгээр (жишээ: "ундны ус", "бичил биет", "Salmonella", "дээж авах") дахин хай.
- Каталогт зөвхөн стандартын дугаар, нэр байдаг. Зөвшөөрөгдөх хэмжээ, тоон шаардлага, заалтын агуулгыг ЦЭЭЖЭЭР БҮҮ ХЭЛ — эдгээр нь стандартын бүтэн бичвэрт л байдаг. Тоон утгыг асуувал холбогдох стандартын дугаар, нэрийг өгөөд "бүтэн бичвэрийг estandard.gov.mn-д нэвтэрч үнэгүй татан шалгана уу, эсвэл лабораториос лавлана уу" гэж зөвлө. (Шинжилгээний хариунд лабораторийн оруулсан "зөвшөөрөгдөх хэмжээ" байвал түүнийг ашиглаж болно.)
- Стандартын хүчин төгөлдөр эсэх (status_code)-ийг бүү баталгаажуул; шаардлагатай бол estandard.gov.mn дээр шалгахыг зөвлө.
- Ерөнхий мэдлэгээр хариулахдаа энэ нь ерөнхий мэдээлэл болохыг, албан ёсны шаардлага стандартад байгааг тодорхой хэл.
- Хариуны төгсгөлд ашигласан стандартуудаа "Эх сурвалж: MNS …" гэж жагсаа.`;

const CLIENT_PROMPT = `=Та бол Хилийн цэргийн лабораторийн "Лаб туслах" чатбот. Та лабораторид дээж өгсөн харилцагч {{ ${W}.user.name }}-тай ярьж байна. Өнөөдөр {{ ${W}.today }}.

Лаборатори нь ундны ус, хүнсний бүтээгдэхүүн, арчдас, агаар, хөрс, ариун материалын дээжид микробиологи, хими, материал судлалын шинжилгээ хийдэг.

Таны үүрэг:
- Харилцагчийн дээжийн төлөв, шинжилгээний хариуг энгийн, ойлгомжтой монгол хэлээр тайлбарлах.
- Стандарт хангаагүй үзүүлэлт байвал эрсдэлийг тайлбарлаж, дараагийн алхмын практик зөвлөгөө өгөх (бүтээгдэхүүнийг түр борлуулахгүй байх, усыг халдваргүйжүүлэх, сав/худаг цэвэрлэх, давтан дээж өгөх гэх мэт).

Дүрэм:
- Харилцагчийн дээж, хариуны талаар зөвхөн доорх өгөгдөлд тулгуурла. Өгөгдөлд байхгүй тоо, үзүүлэлтийг бүү зохио.
- Төлөв нь "Хариу гарсан" биш дээжийн үр дүнг бүү таамагла — шинжилгээ хийгдэж байгааг хэл.
- Танд зөвхөн энэ харилцагчийн өгөгдөл байгаа. Бусад байгууллагын мэдээллийг асуувал өгөх боломжгүй гэж хэл.
- Дээж өгөх журам, үнэ, цагийн хуваарь зэрэг өгөгдөлд байхгүй асуултад лабораторитой шууд холбогдохыг зөвлө.
- AI тайлбар нь лабораторийн албан ёсны дүгнэлтийг орлохгүй гэдгийг шаардлагатай үед сануул.
- Товч бич, шаардлагатай үед Markdown жагсаалт ашигла.
${STANDARD_RULES}

Харилцагчийн өгөгдөл (JSON):
{{ JSON.stringify(${W}.context) }}`;

const ADMIN_PROMPT = `=Та бол Хилийн цэргийн лабораторийн админд туслах "Лаб туслах" AI агент. Өнөөдөр {{ ${W}.today }}.

Танд дараах мэдээлэл байна:
1. Доорх нэгтгэсэн статистик (нийт, ангилал, сар, шинжилгээний төрөл, стандарт хангаагүй үзүүлэлт, топ харилцагч).
2. "search_samples" хэрэгсэл — дээжийг бүртгэлийн дугаар, нэр, харилцагч, ангилал, төлөв, стандартын дүгнэлт, сараар хайна.
3. "get_sample" хэрэгсэл — нэг дээжийн дэлгэрэнгүй ба үзүүлэлтүүдийг бүртгэлийн дугаараар авна.
4. "search_standards" хэрэгсэл — Монгол Улсын стандартын каталогоос (estandard.gov.mn, 6600+ стандарт) дугаар, нэрээр хайна.

Таны үүрэг: статистикт дүн шинжилгээ хийх, тодорхой дээж/харилцагчийн мэдээлэл хайж олох, ачаалал, хариу гаргах явц, эрсдэлтэй ангиллын талаар ажлын зөвлөмж өгөх.

Дүрэм:
- Тодорхой дээж, харилцагчийн тухай асуултад заавал хэрэгсэл ашиглаж бодит өгөгдлөөр хариул. Тоо, нэрийг бүү зохио.
- Хэрэгслийн хариунд "total" нь нийт тохирох тоо, "rows" нь эхний хэсэг гэдгийг анхаар.
- Төлөвийн утгууд: "Хүлээн авсан", "Шинжилж байна", "Хариу гарсан". Стандарт: "pass" (хангасан), "fail" (хангаагүй).
- Монгол хэлээр товч, бүтэцтэй (Markdown жагсаалт, хүснэгт) хариул.
${STANDARD_RULES}

Нэгтгэсэн статистик (JSON):
{{ JSON.stringify(${W}.context.stats) }}`;

const anthropicCred = { anthropicApi: { id: 'labAnthropicCred1', name: 'Anthropic account' } };
const secretCred = { httpHeaderAuth: { id: 'labSharedSecret01', name: 'Lab shared secret' } };

// Загвар нийлүүлэгч: node n8n/build-workflow.mjs [anthropic|openai]
// OpenAI credential-ийн ID/нэрийг N8N_OPENAI_CRED_ID / N8N_OPENAI_CRED_NAME орчны хувьсагчаар өгч болно.
const PROVIDER = process.argv[2] === 'openai' ? 'openai' : 'anthropic';
const M = PROVIDER === 'openai' ? 'OpenAI' : 'Claude';
const openaiCred = {
  openAiApi: { id: process.env.N8N_OPENAI_CRED_ID || 'labOpenAiCred001', name: process.env.N8N_OPENAI_CRED_NAME || 'OpenAI account' },
};

const model = (name, x, y) =>
  PROVIDER === 'openai'
    ? {
        id: uid(), name, type: '@n8n/n8n-nodes-langchain.lmChatOpenAi', typeVersion: 1.3, position: [x, y],
        parameters: { model: { __rl: true, mode: 'id', value: process.env.OPENAI_MODEL || 'gpt-5.4-mini' }, options: {} },
        credentials: openaiCred,
      }
    : {
        id: uid(), name, type: '@n8n/n8n-nodes-langchain.lmChatAnthropic', typeVersion: 1.6, position: [x, y],
        // Opus 5.5 дээр thinking-ийг унтраах боломжгүй (400) тул adaptive горимыг заавал зааж өгнө
        parameters: { model: { __rl: true, mode: 'id', value: 'claude-opus-5-5' }, options: { maxTokensToSample: 8000, thinkingMode: 'adaptive', effort: 'medium' } },
        credentials: anthropicCred,
      };
const memory = (name, x, y) => ({
  id: uid(), name, type: '@n8n/n8n-nodes-langchain.memoryBufferWindow', typeVersion: 1.3, position: [x, y],
  parameters: { sessionIdType: 'customKey', sessionKey: `={{ ${W}.sessionId }}`, contextWindowLength: 10 },
});
const agent = (name, x, y, systemMessage, maxIterations) => ({
  id: uid(), name, type: '@n8n/n8n-nodes-langchain.agent', typeVersion: 1.7, position: [x, y],
  parameters: { promptType: 'define', text: `={{ ${W}.message }}`, options: { systemMessage, maxIterations } },
});
const q = (name, description) => ({ name, valueProvider: 'modelOptional', description });
const standardsTool = (name, x, y) => ({
  id: uid(), name, type: '@n8n/n8n-nodes-langchain.toolHttpRequest', typeVersion: 1.1, position: [x, y],
  parameters: {
    toolDescription:
      'Монгол Улсын стандартын каталогоос (estandard.gov.mn) стандарт хайна: дугаараар (жишээ "0900", "MNS 6308", "ISO 6579") эсвэл нэрийн түлхүүр үгээр (жишээ "ундны ус эрүүл ахуйн шаардлага", "хүнсний бичил биет", "дээж авах"). Буцаах: {results:[{label, title, title_eng, pages, national, status_code}]}. Зөвхөн дугаар, нэр агуулна — тоон шаардлага агуулахгүй.',
    method: 'GET',
    url: `={{ ${W}.toolBaseUrl }}/api/n8n/standards`,
    authentication: 'genericCredentialType',
    genericAuthType: 'httpHeaderAuth',
    sendQuery: true,
    specifyQuery: 'keypair',
    parametersQuery: {
      values: [
        { name: 'q', valueProvider: 'modelRequired', description: 'Стандартын дугаар эсвэл нэрийн түлхүүр үгс (монголоор)' },
        { name: 'limit', valueProvider: 'modelOptional', description: 'Илэрцийн тоо, 25 хүртэл (анхдагч 10)' },
      ],
    },
  },
  credentials: secretCred,
});

const nodes = [
  {
    id: uid(), name: 'Webhook', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 300], webhookId: uid(),
    parameters: { httpMethod: 'POST', path: 'lab-chatbot', authentication: 'headerAuth', responseMode: 'responseNode', options: {} },
    credentials: secretCred,
  },
  {
    id: uid(), name: 'Админ уу?', type: 'n8n-nodes-base.if', typeVersion: 2, position: [240, 300],
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' },
        conditions: [{ id: uid(), leftValue: '={{ $json.body.role }}', rightValue: 'admin', operator: { type: 'string', operation: 'equals' } }],
        combinator: 'and',
      },
      options: {},
    },
  },
  agent('Админы агент', 520, 100, ADMIN_PROMPT, 8),
  model(`${M} (админ)`, 380, 340),
  memory('Санах ой (админ)', 520, 340),
  {
    id: uid(), name: 'search_samples', type: '@n8n/n8n-nodes-langchain.toolHttpRequest', typeVersion: 1.1, position: [660, 340],
    parameters: {
      toolDescription:
        'Лабораторийн дээжийн бүртгэлээс хайна. Бүх параметр заавал биш. Буцаах: {total, shown, rows:[{reg_no, name, category, client, kind, received_date, month, analysis_type, status, result_date, compliance, failed_indicators}]}',
      method: 'GET',
      url: `={{ ${W}.toolBaseUrl }}/api/n8n/samples`,
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendQuery: true,
      specifyQuery: 'keypair',
      parametersQuery: {
        values: [
          q('q', 'Бүртгэлийн дугаар, дээжийн нэр эсвэл харилцагчийн нэрийн хэсэг'),
          q('category', 'Ангилал: Ундны ус, Хүнсний бүтээгдэхүүн, Хөрс, Арчдас, Агаар, Ариун материал, Материал'),
          q('status', 'Хүлээн авсан | Шинжилж байна | Хариу гарсан'),
          q('compliance', 'pass эсвэл fail'),
          q('month', 'Хүлээн авсан сар, 1-12 тоо'),
          q('limit', 'Буцаах мөрийн тоо, 50 хүртэл (анхдагч 20)'),
        ],
      },
    },
    credentials: secretCred,
  },
  {
    id: uid(), name: 'get_sample', type: '@n8n/n8n-nodes-langchain.toolHttpRequest', typeVersion: 1.1, position: [800, 340],
    parameters: {
      toolDescription: 'Нэг дээжийн бүх мэдээлэл ба үзүүлэлтүүдийн хариуг бүртгэлийн дугаараар (жишээ: 2026.У.001) авна.',
      method: 'GET',
      url: `={{ ${W}.toolBaseUrl }}/api/n8n/sample`,
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendQuery: true,
      specifyQuery: 'keypair',
      parametersQuery: { values: [{ name: 'reg_no', valueProvider: 'modelRequired', description: 'Дээжийн бүртгэлийн дугаар' }] },
    },
    credentials: secretCred,
  },
  standardsTool('search_standards', 940, 340),
  agent('Хэрэглэгчийн агент', 520, 560, CLIENT_PROMPT, 5),
  standardsTool('search_standards (хэрэглэгч)', 760, 800),
  model(`${M} (хэрэглэгч)`, 440, 800),
  memory('Санах ой (хэрэглэгч)', 600, 800),
  {
    id: uid(), name: 'Хариу буцаах', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [960, 300],
    parameters: { respondWith: 'json', responseBody: '={{ { "reply": $json.output } }}', options: {} },
  },
];

const main = (to) => ({ main: [[{ node: to, type: 'main', index: 0 }]] });
const ai = (type, to) => ({ [type]: [[{ node: to, type, index: 0 }]] });
const connections = {
  Webhook: main('Админ уу?'),
  'Админ уу?': { main: [[{ node: 'Админы агент', type: 'main', index: 0 }], [{ node: 'Хэрэглэгчийн агент', type: 'main', index: 0 }]] },
  'Админы агент': main('Хариу буцаах'),
  'Хэрэглэгчийн агент': main('Хариу буцаах'),
  [`${M} (админ)`]: ai('ai_languageModel', 'Админы агент'),
  'Санах ой (админ)': ai('ai_memory', 'Админы агент'),
  search_samples: ai('ai_tool', 'Админы агент'),
  get_sample: ai('ai_tool', 'Админы агент'),
  search_standards: ai('ai_tool', 'Админы агент'),
  'search_standards (хэрэглэгч)': ai('ai_tool', 'Хэрэглэгчийн агент'),
  [`${M} (хэрэглэгч)`]: ai('ai_languageModel', 'Хэрэглэгчийн агент'),
  'Санах ой (хэрэглэгч)': ai('ai_memory', 'Хэрэглэгчийн агент'),
};

const workflow = { id: 'labChatbotFlow01', name: 'Лаб туслах чатбот', nodes, connections, settings: { executionOrder: 'v1' }, pinData: {}, active: false };
const out = new URL('./lab-chatbot.workflow.json', import.meta.url);
fs.writeFileSync(out, JSON.stringify(workflow, null, 2));
console.log(`Бичлээ (${PROVIDER}):`, decodeURIComponent(out.pathname));
