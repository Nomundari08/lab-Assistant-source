# Лаб туслах чатбот (n8n)

Вэб сайтын баруун доод буланд байгаа **"Туслах"** чатбот нь n8n дээрх AI агентаар ажилладаг.

```
Вэб чат ──► Лаб сервер (/api/chatbot) ──► n8n Webhook ──► Админ уу?
             эрх шалгаж, зөвхөн тухайн                     ├─ Тийм ► Админы агент (Claude + санах ой + search_samples, get_sample)
             хэрэглэгчийн өгөгдлийг хавсаргана              └─ Үгүй ► Хэрэглэгчийн агент (Claude + санах ой, хэрэгсэлгүй)
                                                                         ▼
                                                                  Хариу буцаах {reply}
```

- **Хэрэглэгчийн агент** зөвхөн тухайн харилцагчийн дээжүүдийг хүлээн авна (хариу гараагүй дээжийн үр дүнг огт илгээхгүй). Хэрэгсэлгүй тул бусдын өгөгдөлд хүрэх боломжгүй.
- **Админы агент** нэгтгэсэн статистикийг хүлээн авч, шаардлагатай үед лаб серверийн `/api/n8n/samples`, `/api/n8n/sample` хэрэгслээр дээж хайна.
- Яриа бүрийг нэвтрэлт тус бүрээр n8n-ийн санах ойд (сүүлийн 10 мессеж) хадгална.

## Тохируулах

### Энэ компьютер дээр (тохируулагдсан)
n8n 2.50.9 нь `~/n8n-local` хавтаст суусан (Node 24-тэй хамт, системийн Node-д нөлөөлөхгүй). Workflow болон хоёр credential аль хэдийн импортлогдож, нийтлэгдсэн.

```bash
npm run n8n        # эсвэл ~/n8n-local/n8n.sh start  →  http://localhost:5678
npm start          # лаб сервер (өөр терминалд)
```

1. http://localhost:5678-ийг анх нээхэд n8n өөрийн админ (owner) бүртгэл үүсгэхийг хүснэ — нэг удаа бөглөнө.
2. Чатбот одоо OpenAI-аар ажиллаж байна (доорх "Загвар нийлүүлэгч"-ийг үз).

### Өөр компьютер / сервер дээр
1. n8n ажиллуулах (Node.js 24+ шаардлагатай, ~3 GB зай): `npx n8n` эсвэл Docker `docker run -it --rm -p 5678:5678 -v n8n_data:/home/node/.n8n n8nio/n8n`. n8n Cloud ашиглаж бас болно — тэр тохиолдолд лаб сервер интернэтээс хандах хаягтай байх ёстой (`PUBLIC_API_URL`).
2. **Workflows → Import from File** → `n8n/lab-chatbot.workflow.json`.
3. Хоёр credential үүсгэж node-уудад сонгоно:

| Нэр | Төрөл | Утга | Node |
|---|---|---|---|
| **Lab shared secret** | Header Auth | Name: `X-Lab-Secret`, Value: `.env` дахь `N8N_SHARED_SECRET` | `Webhook`, `search_samples`, `get_sample` |
| **Anthropic account** | Anthropic | Claude API түлхүүр | `Claude (админ)`, `Claude (хэрэглэгч)` |

4. **Идэвхжүүлэх:**
Workflow-ийг **Active** болгоно. Production webhook хаяг нь `http://localhost:5678/webhook/lab-chatbot`. Энэ хаяг лаб серверийн `.env` дахь `N8N_CHAT_WEBHOOK_URL`-тэй таарч байх ёстой.

5. **Лаб серверийг дахин эхлүүлэх:**
```bash
npm start
```

## Загвар нийлүүлэгч (OpenAI / Claude)

Одоо энэ компьютер дээр **OpenAI** (`gpt-5.4-mini`) ашиглаж байна. Түлхүүр нь n8n-ийн **"OpenAI account"** credential-д хадгалагдсан.

> "n8n Assistant model" бол n8n-ийн өөрийн AI туслахын системийн тохиргоо бөгөөд workflow-д ашиглах боломжгүй. Workflow-д заавал энгийн credential (Credentials → Create → OpenAI) хэрэгтэй.

Солих:
```bash
OPENAI_MODEL=gpt-5.4 node n8n/build-workflow.mjs openai   # өөр OpenAI загвар
node n8n/build-workflow.mjs anthropic                      # Claude руу буцах ("Anthropic account"-д Claude түлхүүр хэрэгтэй)
~/n8n-local/n8n.sh import:workflow --input=n8n/lab-chatbot.workflow.json
~/n8n-local/n8n.sh publish:workflow --id=labChatbotFlow01  # n8n ажиллаж байх үед
```

## Засах

- Prompt (агентын заавар), загвар, санах ойн уртыг `n8n/build-workflow.mjs` дотор засаад `node n8n/build-workflow.mjs` ажиллуулж, дахин импортолно. Эсвэл n8n дээр шууд засна.
- Загвар нь `claude-opus-5-5`, Thinking Mode = **Adaptive**, Effort = Medium. Opus 5.5 дээр thinking-ийг унтраах боломжгүй тул Thinking Mode-ийг "Disabled" болгож болохгүй (400 алдаа). Temperature/Top-K/Top-P тохиргоог бүү нэм.

## Аюулгүй байдал
- n8n webhook болон хэрэгслийн endpoint-ууд `X-Lab-Secret` нууц толгойгоор хамгаалагдсан. Нууц түлхүүрийг солих бол `.env` болон n8n credential хоёуланг шинэчилнэ.
- Хэрэглэгч чатаар ямар ч асуулт тавьсан, сервер түүнд зөвхөн өөрийнх нь өгөгдлийг дамжуулна. Эрхийн хязгаарлалт prompt-оос биш серверээс хамаарна.

---

# Лаб мэдэгдэл (Google Sheets → Gmail)

```
A) Лаб сервер ──► Webhook (lab-notify) ──► Мөр бэлдэх ──► Google Sheet-д мөр нэмэх (Төлөв: Хүлээгдэж буй)
     • шинэ мессеж (админ ↔ харилцагч)
     • шинжилгээний хариу гарсан
B) Google Sheets Trigger (шинэ мөр, минут тутам) ──► Илгээх үү? ──► Gmail илгээх ──┬─► Төлөв: Илгээсэн …
                                                                                 └─► Төлөв: Алдаа: …
```

- Google Sheet нь мэдэгдлийн **дараалал + бүртгэл**: мөр нэмэгдэхэд (лаб сервер эсвэл та гараар) n8n минутын дотор Gmail илгээж, мөрийн **Төлөв** баганыг шинэчилнэ.
- **Гараар имэйл илгээх:** Sheet-д шинэ мөр нэмээд `Хүлээн авагч`, `Гарчиг`, `Агуулга` бөглөнө (Төлөв хоосон).
- Баганууд: `Огноо, Төрөл, Хүлээн авагч, Гарчиг, Харилцагч, Илгээгч, Дээж, Дүгнэлт, Агуулга, Холбоос, Төлөв` — анхны бичлэгээр автоматаар үүснэ.
- Google API түр холболтын алдаа гарвал Sheets унших/бичих алхам 2 секундийн зайтай 3 хүртэл удаа дахин оролдоно.
- `.env` дахь `N8N_NOTIFY_WEBHOOK_URL` тохируулсан бол имэйлийг n8n илгээнэ; хоосон бол SMTP.
- Хүлээн авагчийн имэйлийг сайтын **Мессеж → Имэйл мэдэгдэл**, админ бол мөн **Харилцагчид → Засах** хэсэгт оруулна.
- Workflow-г засах: `n8n/build-notify-workflow.mjs` → `node n8n/build-notify-workflow.mjs` → дахин импортлох.

## Google холбох (нэг удаа)

### 1. Google Cloud OAuth client үүсгэх
1. https://console.cloud.google.com → шинэ project (жишээ: `Lab Assistant`).
2. **APIs & Services → Library**: **Gmail API** болон **Google Sheets API**-г Enable хийнэ.
3. **OAuth consent screen**: User type **External**, App name `Lab Assistant`, өөрийн имэйл. **Test users** хэсэгт илгээгч Gmail хаягаа нэмнэ.
4. **Credentials → Create credentials → OAuth client ID** → Application type **Web application**.
   - Authorized redirect URI: `http://localhost:5678/rest/oauth2-credential/callback`
5. Үүссэн **Client ID** ба **Client Secret**-ийг хуулна.

### 2. n8n дээр холбох
1. http://localhost:5678 → **Overview → Credentials**.
2. **Gmail account** нээж Client ID / Client Secret оруулаад **Sign in with Google** → Gmail хаягаа сонгож зөвшөөрнө.
3. **Google Sheets account** ба **Google Sheets Trigger account**-д мөн адил хийнэ (нэг Client ID ашиглаж болно).

### 3. Google Sheet сонгох ба идэвхжүүлэх
1. Google Drive дээр хоосон Sheet үүсгэнэ (жишээ: `Лаб мэдэгдлийн бүртгэл`). Эхний мөрийн гарчгийг n8n анхны бичлэгээр автоматаар үүсгэнэ.
2. n8n → **Лаб мэдэгдэл (Google Sheets → Gmail)** workflow → `Sheet-д мөр нэмэх`, `Google Sheets Trigger`, `Төлөв: Илгээсэн`, `Төлөв: Алдаа` гэсэн 4 node бүрт **Document** хэсгээс тэр Sheet-ээ сонгоно.
3. Баруун дээд буланд **Publish** (идэвхжүүлэх).
