// Туршилтын имэйл: npm run mail:test -- хүлээн_авагч@имэйл.mn
// Хүлээн авагч өгөөгүй бол ADMIN_NOTIFY_EMAILS руу илгээнэ.
import nodemailer from 'nodemailer';
import { mailConfigured, isValidEmail, APP_URL } from './mailer.js';

const to = (process.argv[2] || process.env.ADMIN_NOTIFY_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean);
if (!mailConfigured()) {
  console.error('SMTP тохиргоо алга: .env-д SMTP_SERVICE=gmail, SMTP_USER, SMTP_PASS бөглөнө үү.');
  process.exit(1);
}
if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
  console.error('.env-д SMTP_USER (Gmail хаяг) болон SMTP_PASS (App Password) бөглөнө үү.');
  process.exit(1);
}
if (!to.length || !to.every(isValidEmail)) {
  console.error('Хүлээн авагчийн имэйл буруу эсвэл хоосон байна. Жишээ: npm run mail:test -- name@example.com');
  process.exit(1);
}

const transport = nodemailer.createTransport({
  ...(process.env.SMTP_SERVICE ? { service: process.env.SMTP_SERVICE } : { host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587) }),
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

try {
  await transport.verify();
  console.log('✓ SMTP сервертэй холбогдож, нэвтэрлээ.');
  const info = await transport.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: to.join(', '),
    subject: 'Хилийн цэргийн лаборатори — туршилтын имэйл',
    text: `Сайн байна уу!\n\nЭнэ бол Хилийн цэргийн лабораторийн имэйл мэдэгдлийн туршилт. Энэ имэйл ирсэн бол тохиргоо зөв байна.\n\nСайт: ${APP_URL()}\n`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18221d">
      <div style="background:#0f3d1e;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;border-bottom:3px solid #c9a227;font-weight:bold">Хилийн цэргийн лаборатори</div>
      <div style="border:1px solid #dfe6e1;border-top:0;padding:20px;border-radius:0 0 10px 10px">
      <p>Сайн байна уу!</p><p>Энэ бол <b>имэйл мэдэгдлийн туршилт</b>. Энэ имэйл ирсэн бол тохиргоо зөв байна ✅</p>
      <p><a href="${APP_URL()}" style="background:#c9a227;color:#18221d;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:bold">Сайт нээх</a></p></div></div>`,
  });
  console.log(`✓ Илгээгдлээ → ${to.join(', ')} (${info.messageId})`);
} catch (e) {
  console.error('✕ Алдаа:', e.message);
  if (/Invalid login|535|BadCredentials|Username and Password not accepted/i.test(e.message))
    console.error('  → Gmail App Password буруу байна. Ердийн нууц үг ажиллахгүй; 2-Step Verification асааж App Password үүсгэнэ үү.');
  process.exit(1);
}
