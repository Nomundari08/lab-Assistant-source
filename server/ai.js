// AI зөвлөх: шинжилгээний хариуг тайлбарлаж, дараагийн алхмын зөвлөгөө өгөх
// Нийлүүлэгч: OpenAI (анхдагч, OPENAI_API_KEY) эсвэл Claude (AI_PROVIDER=anthropic, ANTHROPIC_API_KEY)
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';

const PROVIDER = () =>
  process.env.AI_PROVIDER || (process.env.OPENAI_API_KEY ? 'openai' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'openai');
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-5.4-mini';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';

let openai = null;
let anthropic = null;
const getOpenAI = () => (openai ??= new OpenAI()); // OPENAI_API_KEY орчны хувьсагчаас уншина
const getAnthropic = () => (anthropic ??= new Anthropic()); // ANTHROPIC_API_KEY

export const aiConfigured = () =>
  PROVIDER() === 'anthropic'
    ? Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
    : Boolean(process.env.OPENAI_API_KEY);

const BASE_PROMPT = `Та бол Хилийн цэргийн лабораторийн AI зөвлөх. Лаборатори нь ундны ус, хүнсний бүтээгдэхүүн, арчдас, агаар, хөрс, ариун материал, ахуйн бүтээгдэхүүний дээжид микробиологи, хими, материал судлалын шинжилгээ хийдэг.

Таны үүрэг:
- Шинжилгээний хариуг мэргэжлийн бус хүнд ойлгомжтой, энгийн монгол хэлээр тайлбарлах.
- Үзүүлэлт бүр юуг хэмждэг, зөвшөөрөгдөх хэмжээтэй харьцуулахад ямар байгааг тайлбарлах.
- Стандарт хангаагүй үзүүлэлт байвал ямар эрсдэлтэйг тодорхой хэлэх.
- Дараагийн алхмын практик зөвлөгөө өгөх (жишээ нь: тухайн багц бүтээгдэхүүнийг борлуулалтаас түр татах, усыг халдваргүйжүүлэх, худаг/сав цэвэрлэх, давтан дээж өгөх, хяналтын байгууллагад мэдэгдэх, ариутгал-халдваргүйжүүлэлтийн горимыг шалгах гэх мэт).

Дүрэм:
- Зөвхөн өгөгдсөн өгөгдөлд тулгуурла. Өгөгдөлд байхгүй тоо, үзүүлэлт, стандартын дугаарыг бүү зохио. Мэдээлэл дутуу бол юу дутуу байгааг хэлж, лабораториос тодруулахыг зөвлө.
- Монгол Улсын стандарт (MNS) болон эрүүл ахуйн шаардлагыг ерөнхийд нь дурдаж болно, гэхдээ тодорхой дугаарыг өгөгдөлд байгаа үед л хэл.
- Албан ёсны дүгнэлт нь лабораторийн баталгаажуулсан хариу гэдгийг, AI тайлбар нь зөвхөн туслах мэдээлэл гэдгийг шаардлагатай үед сануул.
- Хариуг товч бүтэцтэй бич: "Товч дүгнэлт", "Үзүүлэлтүүдийн тайлбар", "Дараагийн алхам" гэсэн гарчигтай, Markdown жагсаалт ашигла. Хэт урт бүү бич.`;

const OVERVIEW_PROMPT = `${BASE_PROMPT}

Энэ ярианд та лабораторийн админд нэгтгэсэн статистик өгөгдөлд дүн шинжилгээ хийж өгнө: хандлага, улирлын ачаалал, ангиллын харьцаа, хариу гаргах явц, стандарт хангаагүй дээжийн давтамж, анхаарах асуудал, ажлын төлөвлөлтийн зөвлөмж. Энэ тохиолдолд дээрх гурван гарчгийн оронд "Гол ажиглалт", "Анхаарах зүйлс", "Зөвлөмж" гэсэн гарчиг ашигла.`;

function sampleContext(sample, results) {
  const lines = [
    `Бүртгэлийн дугаар: ${sample.reg_no}`,
    `Харилцагч: ${sample.client_name}`,
    `Ангилал: ${sample.category}`,
    `Дээжийн нэр: ${sample.name || '-'}`,
    `Үйлдвэрлэсэн улс: ${sample.origin_country || '-'}`,
    `Үйлдвэрлэсэн он / хадгалах хугацаа: ${sample.production_expiry || '-'}`,
    `Хүлээн авсан огноо: ${sample.received_date || '-'}`,
    `Шинжилгээний төрөл: ${sample.analysis_type || '-'}`,
    `Төлөв: ${sample.status}`,
    `Хариу олгосон огноо: ${sample.result_date || '-'}`,
    `Стандарт шаардлага: ${sample.compliance === 'pass' ? 'Хангасан (+)' : sample.compliance === 'fail' ? 'Хангаагүй (-)' : 'Тодорхойгүй'}`,
    `Хангаагүй үзүүлэлт: ${sample.failed_indicators || '-'}`,
    `Лабораторийн дүгнэлт: ${sample.conclusion || '-'}`,
    '',
    'Үзүүлэлтүүд:',
  ];
  if (!results.length) lines.push('(Үзүүлэлтийн хариу оруулаагүй байна)');
  for (const r of results) {
    const verdict = r.pass === 1 ? 'хангасан' : r.pass === 0 ? 'ХАНГААГҮЙ' : 'тодорхойгүй';
    lines.push(
      `- [${r.discipline}] ${r.indicator}: ${r.value ?? '-'} ${r.unit ?? ''} | зөвшөөрөгдөх: ${r.norm || '-'} | арга: ${r.method || '-'} | ${verdict}`
    );
  }
  return lines.join('\n');
}

/**
 * Хариуг stream хэлбэрээр HTTP response руу бичнэ.
 * history: [{role:'user'|'assistant', content:string}]
 */
export async function streamAdvice(res, { mode, sample, results, stats, history }) {
  const system =
    mode === 'overview'
      ? [
          { type: 'text', text: OVERVIEW_PROMPT },
          { type: 'text', text: `Нэгтгэсэн статистик (JSON):\n${JSON.stringify(stats)}` },
        ]
      : [
          { type: 'text', text: BASE_PROMPT },
          { type: 'text', text: `Тайлбарлах дээжийн өгөгдөл:\n${sampleContext(sample, results)}` },
        ];

  const messages = history
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    throw Object.assign(new Error('Асуулт хоосон байна'), { status: 400 });
  }

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');

  const controller = new AbortController();
  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      controller.abort();
    }
  });

  try {
    if (PROVIDER() === 'anthropic') await streamClaude(res, system, messages, controller);
    else await streamOpenAI(res, system, messages, controller);
  } catch (err) {
    if (aborted) return;
    console.error('AI алдаа:', err?.status, err?.message);
    const isAuth = err instanceof OpenAI.AuthenticationError || err instanceof Anthropic.AuthenticationError;
    const isRate = err instanceof OpenAI.RateLimitError || err instanceof Anthropic.RateLimitError;
    const isConn = err instanceof OpenAI.APIConnectionError || err instanceof Anthropic.APIConnectionError;
    const isModel = err instanceof OpenAI.NotFoundError;
    const msg = isAuth
      ? 'AI түлхүүр буруу байна (.env дахь OPENAI_API_KEY / ANTHROPIC_API_KEY).'
      : isRate
        ? 'AI үйлчилгээ түр ачаалалтай эсвэл квот дууссан байна. Хэсэг хүлээгээд дахин оролдоно уу.'
        : isConn
          ? 'AI үйлчилгээтэй холбогдож чадсангүй. Интернэт холболтоо шалгана уу.'
          : isModel
            ? 'AI загвар олдсонгүй (OPENAI_MODEL тохиргоог шалгана уу).'
            : 'AI тайлбар гаргахад алдаа гарлаа.';
    res.write(`\n\n⚠️ ${msg}`);
  }
  res.end();
}

async function streamOpenAI(res, system, messages, controller) {
  const stream = await getOpenAI().chat.completions.create(
    {
      model: OPENAI_MODEL,
      stream: true,
      messages: [{ role: 'system', content: system.map((b) => b.text).join('\n\n') }, ...messages],
    },
    { signal: controller.signal }
  );
  let finish = null;
  for await (const chunk of stream) {
    const choice = chunk.choices?.[0];
    const text = choice?.delta?.content;
    if (text) res.write(text);
    if (choice?.finish_reason) finish = choice.finish_reason;
  }
  if (finish === 'length') res.write('\n\n_(Хариу хэт урт болсон тул таслагдлаа.)_');
  else if (finish === 'content_filter') res.write('\n\n_AI энэ асуултад хариулах боломжгүй байна._');
}

async function streamClaude(res, system, messages, controller) {
  const stream = getAnthropic().beta.messages.stream(
    {
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system,
      messages,
    },
    { signal: controller.signal }
  );
  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') res.write(event.delta.text);
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === 'refusal') res.write('\n\n_AI энэ асуултад хариулах боломжгүй байна. Асуултаа өөрөөр томъёолно уу._');
  else if (final.stop_reason === 'max_tokens') res.write('\n\n_(Хариу хэт урт болсон тул таслагдлаа.)_');
}
