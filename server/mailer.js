// Имэйл мэдэгдэл (SMTP). .env-д SMTP_HOST (эсвэл SMTP_SERVICE=gmail) тохируулаагүй бол идэвхгүй.
import nodemailer from 'nodemailer';

// Сувгийн сонголт: N8N_NOTIFY_WEBHOOK_URL байвал n8n (Gmail + Google Sheets), үгүй бол SMTP.
const smtpConfigured = () => Boolean(process.env.SMTP_HOST || process.env.SMTP_SERVICE);
const n8nConfigured = () => Boolean(process.env.N8N_NOTIFY_WEBHOOK_URL && process.env.N8N_SHARED_SECRET);
export const notifyChannel = () => (n8nConfigured() ? 'n8n' : smtpConfigured() ? 'smtp' : null);
export const mailConfigured = () => notifyChannel() !== null;

/** n8n "Лаб мэдэгдэл" workflow руу үйл явдал илгээх */
async function sendViaN8n(payload) {
  try {
    const r = await fetch(process.env.N8N_NOTIFY_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Lab-Secret': process.env.N8N_SHARED_SECRET },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) console.error('n8n мэдэгдэл:', r.status, (await r.text()).slice(0, 200));
  } catch (e) {
    console.error('n8n мэдэгдэл илгээж чадсангүй:', e.message);
  }
}
export const APP_URL = () => (process.env.APP_URL || process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');

let transporter = null;
function getTransport() {
  if (transporter) return transporter;
  const port = Number(process.env.SMTP_PORT || 587);
  transporter = nodemailer.createTransport({
    ...(process.env.SMTP_SERVICE ? { service: process.env.SMTP_SERVICE } : { host: process.env.SMTP_HOST, port }),
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
  });
  return transporter;
}

export const isValidEmail = (e) => typeof e === 'string' && e.length <= 200 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e);

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Шинэ мессежийн мэдэгдлийн имэйл илгээнэ. Алдааг логлоод залгина (хүсэлтийг саатуулахгүй). */
export async function sendMessageNotification({ to, fromName, clientName, body, sampleRef, link }) {
  if (!mailConfigured() || !to.length) return;
  const preview = body.length > 400 ? `${body.slice(0, 400)}…` : body;
  const subject = `Шинэ мессеж: ${fromName}`;
  if (notifyChannel() === 'n8n') return sendViaN8n({ type: 'message', to, subject, fromName, clientName, body: preview, sampleRef, link });
  const text = [
    `${fromName} танд мессеж бичлээ:`,
    '',
    preview,
    sampleRef ? `\nХолбогдох дээж: ${sampleRef}` : '',
    '',
    `Хариу бичих: ${link}`,
    '',
    '— Хилийн цэргийн лаборатори. Энэ имэйл автоматаар илгээгдсэн; хариуг сайт дээрээс бичнэ үү.',
  ].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18221d">
    <div style="background:#0f3d1e;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;border-bottom:3px solid #c9a227;font-weight:bold;font-size:16px">Хилийн цэргийн лаборатори</div>
    <div style="border:1px solid #dfe6e1;border-top:0;padding:20px;border-radius:0 0 10px 10px">
      <p style="margin:0 0 12px"><b>${escHtml(fromName)}</b> танд мессеж бичлээ:</p>
      ${sampleRef ? `<p style="margin:0 0 8px;font-size:12px;color:#14532d">Дээж: ${escHtml(sampleRef)}</p>` : ''}
      <div style="background:#eef6f0;border-radius:12px;padding:12px 14px;white-space:pre-wrap;line-height:1.5">${escHtml(preview)}</div>
      <p style="margin:20px 0 0"><a href="${escHtml(link)}" style="background:#c9a227;color:#18221d;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:bold">Сайтад нэвтэрч хариу бичих</a></p>
      <p style="margin:20px 0 0;font-size:11px;color:#8b93a7">Энэ имэйл автоматаар илгээгдсэн. Мэдэгдлийг сайтын "Мессеж" хэсгээс унтрааж болно.</p>
    </div></div>`;
  try {
    await getTransport().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: to.join(', '),
      subject,
      text,
      html,
    });
  } catch (e) {
    console.error('Имэйл илгээж чадсангүй:', e.message);
  }
}

/** Шинжилгээний хариу гарсан мэдэгдэл (харилцагчид) */
export async function sendResultNotification({ to, clientName, sampleRef, compliance, link }) {
  if (!mailConfigured() || !to.length) return;
  const subject = `Шинжилгээний хариу гарлаа: ${sampleRef}`;
  if (notifyChannel() === 'n8n') return sendViaN8n({ type: 'result', to, subject, fromName: 'Лаборатори', clientName, sampleRef, compliance, link });
  const verdict = compliance === 'pass' ? 'Стандарт шаардлага хангасан' : compliance === 'fail' ? 'Стандарт шаардлага хангаагүй' : '';
  try {
    await getTransport().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: to.join(', '),
      subject,
      text: `${clientName} танаа,\n\nТаны өгсөн дээжийн (${sampleRef}) шинжилгээний хариу гарлаа.${verdict ? `\nДүгнэлт: ${verdict}` : ''}\n\nХариугаа харах: ${link}\n\n— Хилийн цэргийн лаборатори`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18221d"><div style="background:#0f3d1e;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;border-bottom:3px solid #c9a227;font-weight:bold">Хилийн цэргийн лаборатори</div><div style="border:1px solid #dfe6e1;border-top:0;padding:20px;border-radius:0 0 10px 10px"><p><b>${escHtml(clientName)}</b> танаа,</p><p>Таны өгсөн дээжийн <b>шинжилгээний хариу гарлаа</b>.</p><p style="font-size:12px;color:#14532d">Дээж: ${escHtml(sampleRef)}</p>${verdict ? `<p><b>${escHtml(verdict)}</b></p>` : ''}<p><a href="${escHtml(link)}" style="background:#c9a227;color:#18221d;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:bold">Хариугаа харах</a></p></div></div>`,
    });
  } catch (e) {
    console.error('Имэйл илгээж чадсангүй:', e.message);
  }
}
