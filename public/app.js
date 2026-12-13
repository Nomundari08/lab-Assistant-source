// ================= Туслах функцууд =================
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const page = () => $('#page');

// ================= Дүрс тэмдэг, зураглал =================
const ICON_PATHS = {
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7.5 15h9"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
  food: '<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M8.5 7.5c0-1.6 1.5-1.9 1.5-3.5M13.5 7.5c0-1.6 1.5-1.9 1.5-3.5"/>',
  soil: '<path d="M12 20v-7"/><path d="M12 13c0-4-3-6-7-6 0 4 3 6 7 6z"/><path d="M12 11c0-3 2-5 6-5 0 3-2 5-6 5z"/><path d="M4 20h16"/>',
  swab: '<path d="M5 19L16 8"/><circle cx="18" cy="6" r="2.5"/><path d="M3 21l2-2"/>',
  air: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h7"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 9v6M9 12h6"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  list: '<path d="M7 4h11a2 2 0 0 1 2 2v14l-3-2-3 2-3-2-3 2V6"/><path d="M4 4h3v6H4z"/><path d="M11 9h5M11 13h5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-2.5-5.1"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="3"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  chat: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V6a1 1 0 0 1 1-1z"/><path d="M8 10h8M8 13h5"/>',
  send: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3M20 16V6"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
};
const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.flask}</svg>`;
const CATEGORY_ICON = {
  'Ундны ус': 'drop', 'Хүнсний бүтээгдэхүүн': 'food', 'Хөрс': 'soil', 'Арчдас': 'swab', 'Агаар': 'air',
  'Ариун материал': 'shield', 'Материал': 'layers', 'Ахуйн бүтээгдэхүүн': 'home',
};
const catIcon = (c) => icon(CATEGORY_ICON[c] || 'flask');

// Лабораторийн хавтгай зураглал (нэвтрэх хуудас, баннер)
const LAB_ART = `<svg viewBox="0 0 320 210" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="38" y="30" width="96" height="120" rx="6" fill="#f1f4f9"/><rect x="48" y="40" width="34" height="46" rx="3" fill="#e6ebf3"/><rect x="90" y="40" width="34" height="46" rx="3" fill="#e6ebf3"/>
  <rect x="226" y="40" width="62" height="112" rx="4" fill="#f1f4f9" stroke="#e3e8f0" stroke-width="4"/>
  <rect x="24" y="150" width="272" height="10" rx="5" fill="#e6ebf3"/><ellipse cx="160" cy="196" rx="120" ry="7" fill="#e9eef6"/>
  <rect x="40" y="160" width="120" height="34" rx="4" fill="#eef2f8"/><rect x="48" y="168" width="50" height="8" rx="4" fill="#dfe6f1"/>
  <g transform="translate(66 104)"><rect x="0" y="34" width="54" height="8" rx="4" fill="#c3dcc8"/>
    <rect x="6" y="6" width="9" height="30" rx="4.5" fill="#fff" stroke="#8fc79a" stroke-width="2"/><rect x="7.5" y="20" width="6" height="15" rx="3" fill="#1d7f2f"/>
    <rect x="22" y="2" width="9" height="34" rx="4.5" fill="#fff" stroke="#8fc79a" stroke-width="2"/><rect x="23.5" y="16" width="6" height="19" rx="3" fill="#f4a24b"/>
    <rect x="38" y="8" width="9" height="28" rx="4.5" fill="#fff" stroke="#8fc79a" stroke-width="2"/><rect x="39.5" y="22" width="6" height="13" rx="3" fill="#6fd3b0"/></g>
  <g transform="translate(140 56)">
    <path d="M22 0h20v34l22 52a8 8 0 0 1-7.4 11H7.4A8 8 0 0 1 0 86l22-52z" fill="#fff" stroke="#8fc79a" stroke-width="3"/>
    <path d="M11 62h42l9 22a6 6 0 0 1-5.6 8H7.6A6 6 0 0 1 2 84z" fill="#1d7f2f"/><circle cx="24" cy="76" r="4" fill="#a8d8b0"/><circle cx="38" cy="70" r="2.6" fill="#a8d8b0"/>
    <rect x="18" y="-4" width="28" height="8" rx="4" fill="#c3dcc8"/>
    <circle cx="32" cy="-16" r="4" fill="#b9dfc0"/><circle cx="40" cy="-28" r="3" fill="#d6efda"/></g>
  <g transform="translate(222 84)"><path d="M6 62h40l-4 26H10z" fill="#b9dfc0"/>
    <path d="M26 62C24 40 12 30 2 26c10 0 20 8 24 20 2-16 10-28 22-32-8 8-14 24-16 48" fill="#1d7f2f"/>
    <path d="M26 62c4-14 14-22 26-24-10 6-16 14-20 24z" fill="#14632a"/></g>
  <g><circle cx="118" cy="44" r="15" fill="#1d7f2f"/><path d="M112 44l4 4 8-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>
  <g><circle cx="208" cy="34" r="13" fill="#1d7f2f"/><path d="M203 34h10M208 29v10" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></g>
  <g><circle cx="204" cy="108" r="12" fill="#fff" stroke="#1d7f2f" stroke-width="2.5"/><path d="M199 108h3l2-4 3 8 2-4h2" fill="none" stroke="#1d7f2f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>
</svg>`;
$('#loginArt').innerHTML = LAB_ART;
$$('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'X-Requested-With': 'fetch', ...(opts.json ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    body: opts.json ? JSON.stringify(opts.json) : opts.body,
  });
  if (res.status === 401 && path !== '/api/login') {
    showLogin();
    throw new Error('Нэвтрэх шаардлагатай');
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new Error(data?.error || `Алдаа (${res.status})`);
  return data;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2800);
}
function openModal(html) {
  $('#modalBody').innerHTML = html;
  $('#modal').classList.add('open');
}
function closeModal() {
  $('#modal').classList.remove('open');
}
$('#modal').addEventListener('click', (e) => {
  if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal();
});

const STATUS_CLASS = { 'Хариу гарсан': 'released', 'Шинжилж байна': 'progress', 'Хүлээн авсан': 'received' };
const STATUS_ICON = { 'Хариу гарсан': '✓', 'Шинжилж байна': '◔', 'Хүлээн авсан': '○' };
const statusPill = (s) => `<span class="pill ${STATUS_CLASS[s] || 'received'}">${STATUS_ICON[s] || '○'} ${esc(s)}</span>`;
const compliancePill = (c) =>
  c === 'pass'
    ? '<span class="pill pass">✓ Хангасан</span>'
    : c === 'fail'
      ? '<span class="pill fail">✕ Хангаагүй</span>'
      : '<span class="pill none">— Тодорхойгүй</span>';
const monthName = (m) => (m ? `${m}-р сар` : '—');

// Энгийн, аюулгүй Markdown → HTML (AI хариунд)
function md(text) {
  const inline = (s) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[\s(])_(.+?)_(?=[\s).,!?:]|$)/g, '$1<i>$2</i>')
      .replace(/`(.+?)`/g, '<code>$1</code>');
  const out = [];
  let list = null;
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  const lines = String(text).split('\n');
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trimEnd();
    let m;
    // Markdown хүснэгт: | a | b | мөрүүд, 2 дахь мөр нь |---|---|
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[li + 1] || '')) {
      closeList();
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
      const head = cells(line);
      li += 2;
      const body = [];
      while (li < lines.length && /^\s*\|.*\|\s*$/.test(lines[li])) body.push(cells(lines[li++]));
      li--;
      out.push(`<div class="table-wrap"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if ((m = line.match(/^#{1,2}\s+(.*)/))) (closeList(), out.push(`<h3>${inline(m[1])}</h3>`));
    else if ((m = line.match(/^#{3,6}\s+(.*)/))) (closeList(), out.push(`<h4>${inline(m[1])}</h4>`));
    else if ((m = line.match(/^\s*[-*•]\s+(.*)/))) {
      if (list !== 'ul') (closeList(), out.push('<ul>'), (list = 'ul'));
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) {
      if (list !== 'ol') (closeList(), out.push('<ol>'), (list = 'ol'));
      out.push(`<li>${inline(m[1])}</li>`);
    } else if (!line.trim()) closeList();
    else (closeList(), out.push(`<p>${inline(line)}</p>`));
  }
  closeList();
  return out.join('');
}

// ================= Tooltip =================
const tip = $('#tip');
function showTip(e, html) {
  tip.innerHTML = html;
  tip.classList.remove('hidden');
  const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
  tip.style.left = `${x}px`;
  tip.style.top = `${e.clientY + 14}px`;
}
const hideTip = () => tip.classList.add('hidden');
document.addEventListener('mouseover', (e) => {
  const t = e.target.closest('[data-tip]');
  if (t) showTip(e, t.dataset.tip);
});
document.addEventListener('mousemove', (e) => {
  const t = e.target.closest('[data-tip]');
  if (t) showTip(e, t.dataset.tip);
  else hideTip();
});

// ================= Графикууд =================
const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];

/** Сар бүрийн дээжийг ангиллаар давхарласан багана график. Өнгө нь ангиллын нийт тооны дарааллаар тогтмол оноогдоно. */
function stackedMonthly(el, rows, categoryOrder) {
  const top = categoryOrder.slice(0, 5);
  const keys = categoryOrder.length > 5 ? [...top, 'Бусад'] : top;
  const color = Object.fromEntries(keys.map((k, i) => [k, SERIES[i]]));
  const months = [...new Set(rows.map((r) => r.month))].sort((a, b) => a - b);
  if (!months.length) {
    el.innerHTML = '<div class="empty">Өгөгдөл алга</div>';
    return;
  }
  const allMonths = Array.from({ length: Math.max(...months) - Math.min(...months) + 1 }, (_, i) => Math.min(...months) + i);
  const data = allMonths.map((m) => {
    const o = { month: m, total: 0 };
    for (const k of keys) o[k] = 0;
    for (const r of rows.filter((r) => r.month === m)) {
      const k = top.includes(r.category) ? r.category : 'Бусад';
      o[k] += r.n;
      o.total += r.n;
    }
    return o;
  });
  const W = 660, H = 270, L = 40, R = 8, T = 16, B = 28;
  const max = Math.max(...data.map((d) => d.total));
  const step = niceStep(max);
  const yMax = Math.ceil(max / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / yMax);
  const band = (W - L - R) / data.length;
  const bw = Math.min(24, band * 0.6);
  let svg = '';
  for (let v = 0; v <= yMax; v += step) {
    svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)" stroke-width="1"/>`;
    svg += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  }
  const peak = data.reduce((a, b) => (b.total > a.total ? b : a));
  data.forEach((d, i) => {
    const x = L + band * i + (band - bw) / 2;
    let acc = 0;
    const segs = keys.filter((k) => d[k] > 0);
    segs.forEach((k, si) => {
      const y0 = y(acc), y1 = y(acc + d[k]);
      acc += d[k];
      const gap = si > 0 ? 2 : 0; // сегмент хооронд 2px зай
      const h = Math.max(y0 - y1 - gap, 1);
      const isTop = si === segs.length - 1;
      const yy = y1;
      const r = isTop ? Math.min(4, h) : 0;
      const path = `M${x},${yy + h} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${yy + h} Z`;
      const tipHtml = esc(`<b>${monthName(d.month)} · ${esc(k)}</b>${fmt(d[k])} дээж (нийт ${fmt(d.total)})`);
      svg += `<path d="${path}" fill="${color[k]}" data-tip="${tipHtml}"/>`;
    });
    // Ил үл үзэгдэх том hit-area бүх баганад
    svg += `<rect x="${L + band * i}" y="${T}" width="${band}" height="${H - T - B}" fill="transparent" data-tip="${esc(
      `<b>${monthName(d.month)}</b>` + keys.filter((k) => d[k]).map((k) => `${esc(k)}: ${fmt(d[k])}`).join('<br>') + `<br><b>Нийт: ${fmt(d.total)}</b>`
    )}" style="pointer-events:${d.total ? 'none' : 'all'}"/>`;
    svg += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${d.month}</text>`;
    if (d === peak) svg += `<text class="val" x="${x + bw / 2}" y="${y(d.total) - 6}" text-anchor="middle">${fmt(d.total)}</text>`;
  });
  const legend = keys.map((k) => `<span><i style="background:${color[k]}"></i>${esc(k)}</span>`).join('');
  const table = `<div class="table-wrap hidden" data-table><table><thead><tr><th>Сар</th>${keys.map((k) => `<th class="num">${esc(k)}</th>`).join('')}<th class="num">Нийт</th></tr></thead><tbody>${data
    .map((d) => `<tr><td>${monthName(d.month)}</td>${keys.map((k) => `<td class="num">${fmt(d[k])}</td>`).join('')}<td class="num strong">${fmt(d.total)}</td></tr>`)
    .join('')}</tbody></table></div>`;
  el.innerHTML = `<div class="legend">${legend}</div><div class="chart" data-plot><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Сар бүрийн дээжийн тоо, ангиллаар">${svg}</svg></div>${table}`;
}
function niceStep(max) {
  const raw = Math.max(max, 1) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
}

/** Хэвтээ багана (нэг цуваа) — утга нь баганын үзүүрт */
function hbars(el, rows, { label = (r) => r.key, value = (r) => r.n, extra = () => '' } = {}) {
  if (!rows.length) {
    el.innerHTML = '<div class="empty">Өгөгдөл алга</div>';
    return;
  }
  const max = Math.max(...rows.map(value));
  el.innerHTML = rows
    .map((r) => {
      const pct = (value(r) / max) * 100;
      return `<div class="hbar" data-tip="${esc(`<b>${esc(label(r))}</b>${fmt(value(r))}${extra(r)}`)}"><span>${esc(label(r))}</span><div class="track"><div class="fill" style="width:${pct}%"></div></div><span class="n">${fmt(value(r))}</span></div>`;
    })
    .join('');
}

// ================= Нэвтрэх =================
let ME = null;
let META = null;
let loginRole = 'client';
$$('#roleSeg button').forEach((b) =>
  b.addEventListener('click', () => {
    loginRole = b.dataset.role;
    $$('#roleSeg button').forEach((x) => x.classList.toggle('active', x === b));
    $('#lCode').placeholder = loginRole === 'admin' ? 'Нууц үг' : 'Нэвтрэх код';
    $('#lUser').placeholder = loginRole === 'admin' ? 'Нэвтрэх нэр (admin)' : 'Нэвтрэх нэр (жишээ: lab0012)';
  })
);
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#loginErr');
  err.classList.add('hidden');
  try {
    ME = await api('/api/login', { method: 'POST', json: { role: loginRole, username: $('#lUser').value, code: $('#lCode').value } });
    $('#lCode').value = '';
    await start();
  } catch (ex) {
    err.textContent = ex.message;
    err.classList.remove('hidden');
  }
});
$('#logoutBtn').addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  ME = null;
  location.hash = '';
  $('#chatbot')?.remove();
  clearInterval(msgTimer);
  showLogin();
});
function showLogin() {
  $('#shell').classList.add('hidden');
  $('#login').classList.remove('hidden');
}

const NAV = {
  admin: [
    ['dashboard', 'grid', 'Хянах самбар'],
    ['samples', 'list', 'Дээжийн бүртгэл'],
    ['clients', 'users', 'Харилцагчид'],
    ['messages', 'chat', 'Мессеж'],
    ['reports', 'chart', 'Тайлан'],
    ['ai', 'sparkle', 'AI шинжээч'],
    ['settings', 'doc', 'Бланкны тохиргоо'],
  ],
  client: [
    ['my', 'home', 'Миний шинжилгээ'],
    ['messages', 'chat', 'Мессеж'],
  ],
};

async function start() {
  META = await api('/api/meta');
  $('#login').classList.add('hidden');
  $('#shell').classList.remove('hidden');
  $('#whoName').textContent = ME.name;
  $('#whoRole').textContent = ME.role === 'admin' ? 'Админ' : `Хэрэглэгч · ${ME.username}`;
  $('#avatar').textContent = (ME.name || '?').trim().charAt(0).toUpperCase();
  $('#nav').innerHTML = NAV[ME.role].map(([id, ico, label]) => `<button class="nav" data-go="${id}"><span class="ico">${icon(ico)}</span>${label}${id === 'messages' ? '<span class="badge hidden" id="msgBadge"></span>' : ''}</button>`).join('');
  $$('#nav .nav').forEach((b) => b.addEventListener('click', () => (location.hash = `#/${b.dataset.go}`)));
  mountChatbot();
  startMessagePolling();
  route();
}

// ================= Router =================
window.addEventListener('hashchange', () => ME && route());
function route() {
  const [, view = '', arg] = location.hash.split('?')[0].split('/');
  const def = ME.role === 'admin' ? 'dashboard' : 'my';
  const v = view || def;
  const allowed = ME.role === 'admin' ? ['dashboard', 'samples', 'clients', 'messages', 'reports', 'ai', 'settings', 'sample'] : ['my', 'messages', 'sample'];
  const target = allowed.includes(v) ? v : def;
  $$('#nav .nav').forEach((b) => b.classList.toggle('active', b.dataset.go === target || (target === 'sample' && b.dataset.go === (ME.role === 'admin' ? 'samples' : 'my'))));
  const crumbs = { dashboard: 'Хянах самбар', samples: 'Дээжийн бүртгэл', clients: 'Харилцагчид', ai: 'AI шинжээч', my: 'Миний шинжилгээ', sample: 'Шинжилгээний хариу', messages: 'Мессеж', settings: 'Бланкны тохиргоо', reports: 'Тайлан' };
  $('#crumb').textContent = crumbs[target];
  window.scrollTo(0, 0);
  activeThread = null;
  document.body.classList.toggle('on-messages', target === 'messages');
  const views = { dashboard: viewDashboard, samples: viewSamples, clients: viewClients, ai: viewAiOverview, my: viewMy, sample: () => viewSample(arg), messages: () => (ME.role === 'admin' ? viewInbox(arg) : viewClientMessages()), settings: viewReportSettings, reports: viewReports };
  views[target]().catch((e) => (page().innerHTML = `<div class="card">⚠️ ${esc(e.message)}</div>`));
}

// ================= Админ: Хянах самбар =================
async function viewDashboard() {
  page().innerHTML = '<div class="empty">Ачаалж байна…</div>';
  const s = await api('/api/stats');
  const t = s.totals;
  const pending = (t.received || 0) + (t.in_progress || 0);
  const judged = (t.pass || 0) + (t.fail || 0);
  page().innerHTML = `
  <div class="heading"><div><div class="eyebrow">Сайн байна уу, ${esc(ME.name)}</div><h1>Лабораторийн тойм</h1></div>
    <div class="row"><button class="btn secondary" onclick="location.hash='#/ai'">${icon('sparkle')} AI шинжээч</button><button class="btn" onclick="location.hash='#/samples'">${icon('plus')} Дээж бүртгэх</button></div></div>
  <div class="banner"><div><h2>Хүнс, усны аюулгүй байдал — бидний тэргүүлэх зорилго</h2><p>${new Date().getFullYear()} онд ${fmt(t.total)} дээж хүлээн авч, ${fmt(t.released)} хариу гаргасан байна.</p>
    <button class="btn sm" onclick="location.hash='#/samples'">Дээжийн бүртгэл рүү</button></div><div class="art">${LAB_ART}</div></div>
  <div class="section-title"><h2>Дээжийн ангилал</h2><a class="linkbtn" href="#/samples">Бүгдийг харах</a></div>
  <div class="tiles">${s.byCategory.map((c) => `<button class="tile" data-cat="${esc(c.key)}"><span class="ic">${catIcon(c.key)}</span>${esc(c.key)}<small>${fmt(c.n)} дээж</small></button>`).join('')}</div>
  <div class="stats">
    <div class="stat"><div class="label">▤ Нийт дээж</div><strong>${fmt(t.total)}</strong><small>${fmt(t.clients)} харилцагчаас</small></div>
    <div class="stat"><div class="label">✓ Хариу гарсан</div><strong>${fmt(t.released)}</strong><small>${t.total ? Math.round((t.released / t.total) * 100) : 0}% нь</small></div>
    <div class="stat"><div class="label">◔ Хүлээгдэж буй</div><strong>${fmt(pending)}</strong><small>Шинжилж байна: ${fmt(t.in_progress)}</small></div>
    <div class="stat"><div class="label"><span style="color:var(--critical)">✕</span> Стандарт хангаагүй</div><strong>${fmt(t.fail)}</strong><small>${judged ? `${Math.round((t.fail / judged) * 100)}% (дүгнэгдсэн ${fmt(judged)}-аас)` : 'Дүгнэлт оруулаагүй'}</small></div>
    <div class="stat"><div class="label">⏱ Дундаж хугацаа</div><strong>${s.turnaround?.avg_days ?? '—'}${s.turnaround?.avg_days != null ? '<small style="font-size:13px"> өдөр</small>' : ''}</strong><small>Хүлээн авснаас хариу хүртэл</small></div>
  </div>
  <div class="grid2">
    <div class="card"><div class="card-title"><div><h2>Сар бүрийн дээж, ангиллаар</h2><p>Хүлээн авсан сараар · баганыг заахад дэлгэрэнгүй</p></div><button class="linkbtn" id="tblToggle">Хүснэгтээр харах</button></div><div id="chMonthly"></div></div>
    <div class="card"><div class="card-title"><div><h2>Дээжийн ангилал</h2><p>Нийт дээжийн тоо</p></div></div><div id="chCat"></div></div>
  </div>
  <div class="grid2e">
    <div class="card"><div class="card-title"><div><h2>Шинжилгээний төрөл</h2><p>Хүсэлтийн үндэслэлээр</p></div></div><div id="chAnalysis"></div>
      <div class="card-title" style="margin-top:18px"><div><h2>Харилцагчийн төрөл</h2><p>ХЦА — Хилийн цэргийн анги, салбар · ААНБ — аж ахуйн нэгж, байгууллага</p></div></div><div id="chKind"></div></div>
    <div class="card"><div class="card-title"><div><h2>Хамгийн их дээж өгсөн харилцагчид</h2><p>Топ 10</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Харилцагч</th><th>Төрөл</th><th class="num">Дээж</th><th class="num">Хангаагүй</th></tr></thead><tbody>
      ${s.topClients.map((c) => `<tr><td class="strong">${esc(c.key)}</td><td>${esc(c.kind)}</td><td class="num">${fmt(c.n)}</td><td class="num">${fmt(c.fail)}</td></tr>`).join('')}
      </tbody></table></div></div>
  </div>
  <div class="card"><div class="card-title"><div><h2>Хамгийн их давтагдсан стандарт хангаагүй үзүүлэлт</h2><p>Оруулсан үзүүлэлтийн хариунаас</p></div></div><div id="chFailed"></div></div>`;
  $$('.tile[data-cat]').forEach((b) => (b.onclick = () => ((sampleFilters.category = b.dataset.cat), (sampleFilters.page = 1), (location.hash = '#/samples'))));
  stackedMonthly($('#chMonthly'), s.byMonthCategory, s.byCategory.map((c) => c.key));
  $('#tblToggle').onclick = (e) => {
    const tbl = $('#chMonthly [data-table]'), plot = $('#chMonthly [data-plot]');
    const showTable = tbl.classList.contains('hidden');
    tbl.classList.toggle('hidden', !showTable);
    plot.classList.toggle('hidden', showTable);
    e.target.textContent = showTable ? 'Графикаар харах' : 'Хүснэгтээр харах';
  };
  hbars($('#chCat'), s.byCategory, { extra: (r) => (r.fail ? `<br>Хангаагүй: ${fmt(r.fail)}` : '') });
  hbars($('#chAnalysis'), s.byAnalysis);
  hbars($('#chKind'), s.byKind);
  if (s.failedIndicators.length) hbars($('#chFailed'), s.failedIndicators);
  else $('#chFailed').innerHTML = '<div class="note">Одоогоор стандарт хангаагүй үзүүлэлт бүртгэгдээгүй байна. Дээж бүрийн үзүүлэлтийн хариуг оруулахад энд автоматаар харагдана.</div>';
}

// ================= Админ: Дээжийн бүртгэл =================
const sampleFilters = { q: '', category: '', status: '', compliance: '', month: '', page: 1, clientId: '' };
async function viewSamples() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  if (params.get('client')) sampleFilters.clientId = params.get('client');
  const opt = (arr, cur, all) => `<option value="">${all}</option>` + arr.map((v) => `<option ${String(v) === String(cur) ? 'selected' : ''} value="${esc(v)}">${esc(v)}</option>`).join('');
  page().innerHTML = `
  <div class="heading"><div><div class="eyebrow">Лабораторийн менежмент</div><h1>Дээжийн бүртгэл</h1><p>Дээж хүлээн авах, шинжилгээний хариу оруулах, Excel импорт/экспорт.</p></div>
    <div class="row">
      <label class="btn ghost" style="cursor:pointer">${icon('upload')} Excel импорт<input type="file" id="importFile" accept=".xlsx,.xls" hidden></label>
      <a class="btn ghost" href="/api/export.xlsx" style="text-decoration:none">${icon('download')} Excel татах</a>
      <button class="btn" id="newSampleBtn">${icon('plus')} Шинэ дээж</button>
    </div></div>
  <div class="card">
    <div class="filters">
      <span class="search">${icon('search')}<input id="fQ" placeholder="Дугаар, дээж, харилцагч хайх…" value="${esc(sampleFilters.q)}"></span>
      <select id="fCat">${opt(META.categories, sampleFilters.category, 'Бүх ангилал')}</select>
      <select id="fStatus">${opt(META.statuses, sampleFilters.status, 'Бүх төлөв')}</select>
      <select id="fComp"><option value="">Стандарт: бүгд</option><option value="pass" ${sampleFilters.compliance === 'pass' ? 'selected' : ''}>✓ Хангасан</option><option value="fail" ${sampleFilters.compliance === 'fail' ? 'selected' : ''}>✕ Хангаагүй</option><option value="none" ${sampleFilters.compliance === 'none' ? 'selected' : ''}>— Тодорхойгүй</option></select>
      <select id="fMonth"><option value="">Бүх сар</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${String(sampleFilters.month) === String(i + 1) ? 'selected' : ''}>${i + 1}-р сар</option>`).join('')}</select>
      ${sampleFilters.clientId ? `<button class="btn secondary sm" id="clearClient">Харилцагчийн шүүлтүүр ✕</button>` : ''}
    </div>
    <div class="table-wrap"><table><thead><tr><th>Бүртгэлийн №</th><th>Харилцагч</th><th>Дээж</th><th>Ангилал</th><th>Хүлээн авсан</th><th>Төлөв</th><th>Стандарт</th></tr></thead><tbody id="sampleRows"></tbody></table></div>
    <div class="pager" id="pager"></div>
  </div>`;
  let timer;
  $('#fQ').oninput = (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => ((sampleFilters.q = e.target.value), (sampleFilters.page = 1), loadSamples()), 250);
  };
  $('#fCat').onchange = (e) => ((sampleFilters.category = e.target.value), (sampleFilters.page = 1), loadSamples());
  $('#fStatus').onchange = (e) => ((sampleFilters.status = e.target.value), (sampleFilters.page = 1), loadSamples());
  $('#fComp').onchange = (e) => ((sampleFilters.compliance = e.target.value), (sampleFilters.page = 1), loadSamples());
  $('#fMonth').onchange = (e) => ((sampleFilters.month = e.target.value), (sampleFilters.page = 1), loadSamples());
  if ($('#clearClient')) $('#clearClient').onclick = () => ((sampleFilters.clientId = ''), (location.hash = '#/samples'));
  $('#newSampleBtn').onclick = () => newSampleModal();
  $('#importFile').onchange = (e) => importExcel(e.target.files[0]);
  await loadSamples();
}

async function loadSamples() {
  const qs = new URLSearchParams(Object.entries(sampleFilters).filter(([, v]) => v !== '' && v != null));
  qs.set('limit', 50);
  const data = await api(`/api/samples?${qs}`);
  $('#sampleRows').innerHTML =
    data.rows
      .map(
        (r) => `<tr class="click" data-id="${r.id}"><td class="strong">${esc(r.reg_no)}</td><td><div class="strong">${esc(r.client_name)}</div><div class="sub">${esc(r.client_kind)} · ${esc(r.client_username)}</div></td>
      <td>${esc(r.name || '—')}</td><td>${esc(r.category)}</td><td>${esc(r.received_date || monthName(r.month))}</td><td>${statusPill(r.status)}</td><td>${compliancePill(r.compliance)}</td></tr>`
      )
      .join('') || '<tr><td colspan="7" class="empty">Тохирох дээж олдсонгүй.</td></tr>';
  $$('#sampleRows tr[data-id]').forEach((tr) => (tr.onclick = () => (location.hash = `#/sample/${tr.dataset.id}`)));
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  $('#pager').innerHTML = `<span>Нийт ${fmt(data.total)} дээж · ${data.page}/${pages} хуудас</span><span class="row">
    <button class="btn ghost sm" ${data.page <= 1 ? 'disabled' : ''} id="pPrev">← Өмнөх</button><button class="btn ghost sm" ${data.page >= pages ? 'disabled' : ''} id="pNext">Дараах →</button></span>`;
  $('#pPrev').onclick = () => (sampleFilters.page--, loadSamples());
  $('#pNext').onclick = () => (sampleFilters.page++, loadSamples());
}

async function importExcel(file) {
  if (!file) return;
  toast('Импортлож байна…');
  try {
    const r = await api('/api/import', { method: 'POST', body: await file.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } });
    META = await api('/api/meta');
    showCredentials(`${fmt(r.added)} дээж нэмэгдлээ${r.skipped ? `, ${fmt(r.skipped)} давхардсан тул алгасав` : ''}.`, r.credentials);
    loadSamples();
  } catch (e) {
    toast(e.message);
  }
}

function credentialsCsv(list) {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const csv = '﻿Харилцагч,Нэвтрэх нэр,Код\n' + list.map((c) => [c.name, c.username, c.code].map(q).join(',')).join('\n');
  return URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
}
function showCredentials(title, list) {
  openModal(`<div class="modal-head"><div><div class="eyebrow">Импорт</div><h2>${esc(title)}</h2></div><button class="close" data-close>×</button></div>
    ${list.length ? `<div class="cred">${fmt(list.length)} шинэ харилцагч үүслээ. Нэвтрэх кодыг зөвхөн одоо харуулна — файлаар татаж аваад харилцагч бүрт тараана уу.</div>
    <div class="table-wrap" style="max-height:340px"><table><thead><tr><th>Харилцагч</th><th>Нэвтрэх нэр</th><th>Код</th></tr></thead><tbody>
    ${list.slice(0, 200).map((c) => `<tr><td>${esc(c.name)}</td><td class="strong">${esc(c.username)}</td><td><code>${esc(c.code)}</code></td></tr>`).join('')}</tbody></table></div>
    <div class="actions"><a class="btn" download="nevtreh-kod.csv" href="${credentialsCsv(list)}" style="text-decoration:none">⇩ CSV татах</a></div>` : '<div class="note">Шинэ харилцагч үүсээгүй.</div>'}`);
}

// ---- Шинэ дээж ----
function newSampleModal() {
  openModal(`<div class="modal-head"><div><div class="eyebrow">Дээж хүлээн авах</div><h2>Шинэ дээж бүртгэх</h2></div><button class="close" data-close>×</button></div>
  <form id="nsForm">
    <div class="formgrid">
      <div class="field full"><label>Харилцагч (бүртгэлтэйг хайх эсвэл шинэ нэр бичих)</label><input name="client_name" list="clientList" required autocomplete="off" placeholder="Байгууллага / ангийн нэр"><datalist id="clientList"></datalist></div>
      <div class="field"><label>Харилцагчийн төрөл (шинэ бол)</label><select name="client_kind"><option value="ААНБ">ААНБ</option><option value="ХЦА">ХЦА</option></select></div>
      <div class="field"><label>Регистр / утас (шинэ бол)</label><input name="client_contact"></div>
      <div class="field"><label>Ангилал</label><select name="category">${[...new Set([...META.categories, 'Ундны ус', 'Хүнсний бүтээгдэхүүн'])].map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div class="field"><label>Дээжийн нэр</label><input name="name" required></div>
      <div class="field"><label>Бүртгэлийн дугаар (хоосон бол автомат)</label><input name="reg_no" placeholder="2026.У.001"></div>
      <div class="field"><label>Хүлээн авсан огноо</label><input type="date" name="received_date" value="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="field"><label>Шинжилгээний төрөл</label><select name="analysis_type">${META.analysisTypes.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div class="field"><label>Үйлдвэрлэсэн улс</label><input name="origin_country"></div>
      <div class="field"><label>Үйлдвэрлэсэн / хадгалах хугацаа</label><input name="production_expiry"></div>
      <div class="field"><label>Цувралын дугаар</label><input name="batch_no"></div>
      <div class="field"><label>Дээжийн хэмжээ</label><input name="test_qty" placeholder="500мл"></div>
      <div class="field"><label>Бүртгэл хөтөлсөн</label><input name="registered_by"></div>
    </div>
    <div class="actions"><button type="button" class="btn ghost" data-close>Болих</button><button class="btn">Бүртгэх</button></div>
  </form>`);
  const input = $('#nsForm [name=client_name]');
  let clients = [];
  let t;
  input.oninput = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      clients = await api(`/api/clients?q=${encodeURIComponent(input.value)}`);
      $('#clientList').innerHTML = clients.slice(0, 30).map((c) => `<option value="${esc(c.name)}">${esc(c.kind)} · ${esc(c.username)}</option>`).join('');
    }, 200);
  };
  $('#nsForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    const match = clients.find((c) => c.name.trim().toLowerCase() === body.client_name.trim().toLowerCase());
    if (match) body.client_id = match.id;
    try {
      const r = await api('/api/samples', { method: 'POST', json: body });
      META = await api('/api/meta');
      if (r.credentials) {
        openModal(`<div class="modal-head"><div><div class="eyebrow">Шинэ харилцагч</div><h2>Дээж бүртгэгдлээ</h2></div><button class="close" data-close>×</button></div>
        <div class="cred"><b>${esc(r.credentials.name)}</b> харилцагчийн нэвтрэх мэдээлэл (зөвхөн одоо харагдана):<br><br>Нэвтрэх нэр: <code>${esc(r.credentials.username)}</code> &nbsp; Код: <code>${esc(r.credentials.code)}</code></div>
        <div class="actions"><button class="btn" onclick="location.hash='#/sample/${r.id}'" data-close>Дээжийг нээх</button></div>`);
      } else {
        closeModal();
        toast('Дээж амжилттай бүртгэгдлээ');
        location.hash = `#/sample/${r.id}`;
      }
    } catch (ex) {
      toast(ex.message);
    }
  };
}

// ================= Дээжийн дэлгэрэнгүй (админ + хэрэглэгч) =================
const TEMPLATES = {
  'Ундны ус': [
    ['Микробиологи', 'Нийт бактерийн тоо', 'КОЕ/мл'], ['Микробиологи', 'Гэдэсний бүлгийн нян', '100 мл-т'], ['Микробиологи', 'E.coli', '100 мл-т'],
    ['Хими', 'pH', ''], ['Хими', 'Ерөнхий хатуулаг', 'мг-экв/л'], ['Хими', 'Нитрат', 'мг/л'], ['Хими', 'Аммони', 'мг/л'], ['Хими', 'Төмөр', 'мг/л'], ['Хими', 'Фтор', 'мг/л'],
  ],
  'Хүнсний бүтээгдэхүүн': [
    ['Микробиологи', 'Нийт бичил биетний тоо', 'КОЕ/г'], ['Микробиологи', 'Гэдэсний бүлгийн нян', 'г-т'], ['Микробиологи', 'Мөөгөнцөр, хөгц', 'КОЕ/г'],
    ['Микробиологи', 'Salmonella', '25 г-т'], ['Микробиологи', 'Staphylococcus aureus', 'г-т'], ['Хими', 'Чийг', '%'],
  ],
  Арчдас: [['Микробиологи', 'Гэдэсний бүлгийн нян', ''], ['Микробиологи', 'Staphylococcus aureus', ''], ['Микробиологи', 'Нийт бичил биетний тоо', 'КОЕ']],
  Агаар: [['Микробиологи', 'Нийт бичил биетний тоо', 'КОЕ/м³'], ['Микробиологи', 'Мөөгөнцөр, хөгц', 'КОЕ/м³'], ['Микробиологи', 'Staphylococcus aureus', 'КОЕ/м³']],
  'Ариун материал': [['Микробиологи', 'Ариун чанар', '']],
  Хөрс: [['Микробиологи', 'Гэдэсний бүлгийн нян', 'г-т'], ['Микробиологи', 'Гельминтийн өндөг', 'кг-т']],
};

async function viewSample(id) {
  page().innerHTML = '<div class="empty">Ачаалж байна…</div>';
  const { sample: s, results, released } = await api(`/api/samples/${encodeURIComponent(id)}`);
  const admin = ME.role === 'admin';
  const back = admin ? '#/samples' : '#/my';
  const verdict = !released
    ? `<div class="verdict none"><span class="big">◔</span><div><b>Хариу хараахан гараагүй байна</b><div>Төлөв: ${esc(s.status)}. Лаборатори хариуг баталгаажуулсны дараа энд харагдана.</div></div></div>`
    : s.compliance === 'pass'
      ? `<div class="verdict pass"><span class="big">✓</span><div><b>Стандарт шаардлага хангасан</b><div>Шинжилсэн бүх үзүүлэлт зөвшөөрөгдөх хэмжээнд байна.</div></div></div>`
      : s.compliance === 'fail'
        ? `<div class="verdict fail"><span class="big">✕</span><div><b>Стандарт шаардлага хангаагүй</b><div>Хангаагүй үзүүлэлт: ${esc(s.failed_indicators || '—')}</div></div></div>`
        : `<div class="verdict none"><span class="big">—</span><div><b>Стандартын дүгнэлт оруулаагүй</b></div></div>`;

  const resultTable = results.length
    ? `<div class="table-wrap"><table><thead><tr><th>Чиглэл</th><th>Үзүүлэлт</th><th>Хариу</th><th>Зөвшөөрөгдөх хэмжээ</th><th>Арга / стандарт</th><th>Дүгнэлт</th></tr></thead><tbody>
      ${results.map((r) => `<tr><td>${esc(r.discipline)}</td><td class="strong">${esc(r.indicator)}</td><td>${esc(r.value ?? '—')} ${esc(r.unit || '')}</td><td>${esc(r.norm || '—')}</td><td>${esc(r.method || '—')}</td><td>${r.pass === 1 ? '<span class="pill pass">✓ Хангасан</span>' : r.pass === 0 ? '<span class="pill fail">✕ Хангаагүй</span>' : '<span class="pill none">—</span>'}</td></tr>`).join('')}
      </tbody></table></div>`
    : `<div class="note">${released ? 'Үзүүлэлт тус бүрийн хариу оруулаагүй байна.' : 'Шинжилгээ хийгдэж байна.'}</div>`;

  page().innerHTML = `
  <div class="row" style="margin-bottom:12px"><a href="${back}" class="btn ghost sm">${icon('back')} Буцах</a></div>
  <div class="hero"><div class="ic">${catIcon(s.category)}</div>
    <div class="info"><div class="code">${esc(s.category)} · ${esc(s.analysis_type || 'Шинжилгээ')}</div><h2>${esc(s.name || s.category)}</h2><p>${esc(s.client_name)}</p>
      <div class="row">${statusPill(s.status)}${released ? compliancePill(s.compliance) : ''}
        <a class="btn secondary sm" href="${admin ? `#/messages/${s.client_id}?sample=${s.id}` : `#/messages?sample=${s.id}`}">${icon('chat')} ${admin ? 'Харилцагчид мессеж бичих' : 'Лабораторид асуулт илгээх'}</a></div></div>
    <div class="meta"><div class="code"><strong>${esc(s.reg_no)}</strong>Бүртгэлийн №</div><div class="code"><strong>${released ? fmt(results.length) : '—'}</strong>Үзүүлэлт</div><div class="code"><strong>${esc(s.received_date || monthName(s.month))}</strong>Хүлээн авсан</div></div></div>
  ${verdict}
  <div class="grid2">
    <div>
      <div class="card"><div class="card-title"><div><h2>Шинжилгээний хариу</h2><p>${s.result_date ? `Хариу олгосон: ${esc(s.result_date)}` : 'Үзүүлэлтүүд'}</p></div>${released ? `<div class="row" style="gap:6px"><a class="btn sm" href="/api/samples/${s.id}/report.pdf">${icon('download')} PDF татах</a><button class="btn ghost sm" onclick="window.print()">⎙ Хэвлэх</button></div>` : ''}</div>
        ${resultTable}
        ${s.conclusion ? `<div class="note" style="margin-top:12px"><b>Лабораторийн дүгнэлт:</b> ${esc(s.conclusion)}</div>` : ''}
      </div>
      <div id="aiBox"></div>
    </div>
    <div class="card"><div class="card-title"><h2>Дээжийн мэдээлэл</h2></div>
      <div class="kv" style="grid-template-columns:1fr">
        ${[
          ['Харилцагч', `${s.client_name} (${s.client_kind})`],
          ['Хүлээн авсан', s.received_date || monthName(s.month)],
          ['Үйлдвэрлэсэн улс', s.origin_country],
          ['Үйлдвэрлэсэн / хадгалах хугацаа', s.production_expiry],
          ['Цувралын дугаар', s.batch_no],
          ['Дээжийн хэмжээ', [s.model_qty, s.test_qty].filter(Boolean).join(' / ')],
          ['Бүртгэл хөтөлсөн', s.registered_by],
        ]
          .map(([k, v]) => `<div><small>${k}</small><span>${esc(v || '—')}</span></div>`)
          .join('')}
      </div></div>
  </div>
  ${admin ? '<div id="editBox"></div>' : ''}`;

  if (released) {
    const chips = ['Миний хариуг энгийнээр тайлбарлаж өгөөч', 'Дараа нь юу хийх ёстой вэ?', 'Энэ бүтээгдэхүүн/усыг хэрэглэж болох уу?', 'Давтан шинжилгээ хэрэгтэй юу?'];
    mountChat($('#aiBox'), { mode: 'sample', sampleId: s.id, title: 'AI тайлбарлагч', subtitle: 'Хариуг тайлбарлаж, дараагийн алхмыг зөвлөнө', chips });
  }
  if (admin) mountEditor($('#editBox'), s, results);
}

function mountEditor(el, s, results) {
  const rows = results.length ? results : [];
  el.innerHTML = `<div class="card"><div class="card-title"><div><h2>Хариу оруулах / засах</h2><p>Сорилтын дүнгийн хуудсанд гарах мэдээлэл. Үзүүлэлт бүрийн дүгнэлтээс стандарт хангасан эсэх автоматаар тооцогдоно.</p></div>
    <div class="row"><a class="btn ghost sm" href="/api/samples/${s.id}/report.pdf" target="_blank" rel="noopener">${icon('doc')} PDF урьдчилж харах</a><button class="btn danger sm" id="delSample">Устгах</button></div></div>
    <form id="editForm">
      <div class="formgrid">
        <div class="field"><label>Төлөв</label><select name="status">${META.statuses.map((v) => `<option ${v === s.status ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="field"><label>Хариу олгосон огноо</label><input type="date" name="result_date" value="${esc(s.result_date || '')}"></div>
        <div class="field"><label>Стандарт (үзүүлэлтгүй үед)</label><select name="compliance"><option value="">— Тодорхойгүй</option><option value="pass" ${s.compliance === 'pass' ? 'selected' : ''}>✓ Хангасан</option><option value="fail" ${s.compliance === 'fail' ? 'selected' : ''}>✕ Хангаагүй</option></select></div>
        <div class="field"><label>Шинжээчийн код</label><input name="analyst_code" value="${esc(s.analyst_code || '')}" placeholder="01, 02"></div>
        <div class="field"><label>Шинжилгээ эхэлсэн огноо</label><input type="date" name="test_start_date" value="${esc(s.test_start_date || '')}"></div>
        <div class="field"><label>Шинжилгээ дууссан огноо</label><input type="date" name="test_end_date" value="${esc(s.test_end_date || '')}"></div>
        <div class="field"><label>Дээжийн нэр</label><input name="name" value="${esc(s.name || '')}"></div>
        <div class="field"><label>Тоо хэмжээ, нэгж</label><input name="test_qty" value="${esc(s.test_qty || '')}" placeholder="3кг"></div>
        <div class="field"><label>Үйлдвэрлэсэн улс</label><input name="origin_country" value="${esc(s.origin_country || '')}"></div>
        <div class="field full"><label>Бүтээгдэхүүний хугацаа (үйлдвэрлэсэн / дуусах)</label><input name="production_expiry" value="${esc(s.production_expiry || '')}" placeholder="2026.06.29 2027.06.28"></div>
        <div class="field full"><label>Лабораторийн дүгнэлт (PDF-д "Дүгнэлт" мөрөөр гарна)</label><textarea name="conclusion" rows="2">${esc(s.conclusion || '')}</textarea></div>
      </div>
      <div class="card-title" style="margin:18px 0 8px"><h2 style="font-size:14px">Үзүүлэлтүүд</h2>
        <div class="row">${TEMPLATES[s.category] ? `<button type="button" class="btn secondary sm" id="tplBtn">Загвар үзүүлэлт нэмэх (${esc(s.category)})</button>` : ''}<button type="button" class="btn ghost sm" id="addRow">+ Мөр нэмэх</button></div></div>
      <div class="table-wrap"><table class="res-editor"><thead><tr><th>Чиглэл</th><th>Үзүүлэлт</th><th>Үр дүн</th><th>Нэгж</th><th>Зөвшөөрөгдөх дээд хэмжээ</th><th>Аргын стандарт</th><th>Дүгнэлт</th><th></th></tr></thead><tbody id="resRows"></tbody></table></div>
      <div class="actions"><button class="btn">Хадгалах</button></div>
    </form></div>`;
  const addRow = (r = {}) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><select data-k="discipline">${META.disciplines.map((d) => `<option ${d === r.discipline ? 'selected' : ''}>${d}</option>`).join('')}</select></td>
      <td style="min-width:200px"><input data-k="indicator" value="${esc(r.indicator || '')}"></td><td><input data-k="value" value="${esc(r.value || '')}"></td>
      <td><input data-k="unit" value="${esc(r.unit || '')}" style="width:80px"></td><td><input data-k="norm" value="${esc(r.norm || '')}"></td>
      <td><input data-k="method" value="${esc(r.method || '')}"></td>
      <td><select data-k="pass"><option value="">—</option><option value="1" ${r.pass === 1 ? 'selected' : ''}>✓ Хангасан</option><option value="0" ${r.pass === 0 ? 'selected' : ''}>✕ Хангаагүй</option></select></td>
      <td><button type="button" class="btn ghost sm" title="Устгах">✕</button></td>`;
    tr.querySelector('button').onclick = () => tr.remove();
    $('#resRows').appendChild(tr);
  };
  rows.forEach(addRow);
  $('#addRow').onclick = () => addRow();
  if ($('#tplBtn')) $('#tplBtn').onclick = () => TEMPLATES[s.category].forEach(([discipline, indicator, unit]) => addRow({ discipline, indicator, unit }));
  $('#delSample').onclick = async () => {
    if (!confirm(`${s.reg_no} дээжийг устгах уу?`)) return;
    await api(`/api/samples/${s.id}`, { method: 'DELETE' });
    toast('Устгагдлаа');
    location.hash = '#/samples';
  };
  $('#editForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    body.results = $$('#resRows tr').map((tr) => Object.fromEntries($$('[data-k]', tr).map((i) => [i.dataset.k, i.value])));
    body.results.forEach((r) => (r.pass = r.pass === '' ? null : Number(r.pass)));
    try {
      await api(`/api/samples/${s.id}`, { method: 'PUT', json: body });
      toast('Хадгалагдлаа');
      viewSample(s.id);
    } catch (ex) {
      toast(ex.message);
    }
  };
}

// ================= AI чат =================
function mountChat(el, { mode, sampleId, title, subtitle, chips }) {
  const history = [];
  el.innerHTML = `<div class="ai"><div class="ai-head"><div class="spark">${icon('sparkle')}</div><div><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div></div>
    ${ME.ai ? '' : '<div class="note">AI одоогоор тохируулагдаагүй байна. Системийн админ серверт ANTHROPIC_API_KEY тохируулсны дараа ажиллана.</div>'}
    <div class="msgs"></div>
    <div class="chips">${chips.map((c) => `<button type="button" class="chip">${esc(c)}</button>`).join('')}</div>
    <form class="composer"><textarea placeholder="Асуултаа бичнэ үү…" ${ME.ai ? '' : 'disabled'}></textarea><button class="btn" ${ME.ai ? '' : 'disabled'}>Илгээх</button></form>
    <div class="disclaimer">AI тайлбар нь туслах мэдээлэл бөгөөд лабораторийн албан ёсны дүгнэлтийг орлохгүй.</div></div>`;
  const msgs = $('.msgs', el), ta = $('textarea', el), btn = $('.composer .btn', el);
  let busy = false;
  const add = (role, html) => {
    const d = document.createElement('div');
    d.className = `msg ${role}`;
    d.innerHTML = html;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  };
  async function send(text) {
    if (busy || !text.trim() || !ME.ai) return;
    busy = true;
    btn.disabled = true;
    history.push({ role: 'user', content: text.trim() });
    add('user', esc(text.trim()));
    const out = add('assistant typing', '');
    let acc = '';
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
        body: JSON.stringify({ mode, sampleId, messages: history }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'AI алдаа');
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        out.innerHTML = md(acc);
        msgs.scrollTop = msgs.scrollHeight;
      }
      history.push({ role: 'assistant', content: acc });
    } catch (e) {
      out.innerHTML = `⚠️ ${esc(e.message)}`;
      history.pop();
    }
    out.classList.remove('typing');
    busy = false;
    btn.disabled = false;
  }
  $$('.chip', el).forEach((c) => (c.onclick = () => send(c.textContent)));
  $('.composer', el).onsubmit = (e) => {
    e.preventDefault();
    const t = ta.value;
    ta.value = '';
    send(t);
  };
  ta.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('.composer', el).requestSubmit();
    }
  };
}

async function viewAiOverview() {
  page().innerHTML = `<div class="heading"><div><div class="eyebrow">Дата анализ</div><h1>AI шинжээч</h1><p>Лабораторийн нэгтгэсэн статистикт тулгуурлан хандлага, эрсдэл, ажлын төлөвлөлтийн зөвлөмж авах.</p></div></div><div id="aiOverview"></div>`;
  mountChat($('#aiOverview'), {
    mode: 'overview',
    title: 'Лабораторийн дата шинжээч',
    subtitle: 'Нийт бүртгэлийн статистикт дүн шинжилгээ хийнэ',
    chips: ['Энэ оны ерөнхий дүгнэлт хийж өгөөч', 'Аль сард ачаалал их байна, яаж төлөвлөх вэ?', 'Хариу гаргах явцыг хэрхэн сайжруулах вэ?', 'Ямар ангилалд анхаарах хэрэгтэй вэ?'],
  });
}

// ================= Админ: Харилцагчид =================
async function viewClients() {
  page().innerHTML = `<div class="heading"><div><div class="eyebrow">Хэрэглэгчийн эрх</div><h1>Харилцагчид</h1><p>Харилцагч бүр нэвтрэх нэр, кодоор өөрийн шинжилгээний хариуг харна.</p></div>
    <div class="row"><span id="credMissing"></span><a class="btn ghost" id="credDownload" href="/api/clients/credentials.xlsx">${icon('download')} Нэвтрэх мэдээлэл татах</a><button class="btn" id="newClient">+ Шинэ харилцагч</button></div></div>
    <div class="card"><div class="filters"><input id="cQ" placeholder="Нэр эсвэл нэвтрэх нэрээр хайх…"></div>
    <div class="table-wrap"><table><thead><tr><th>Харилцагч</th><th>Төрөл</th><th>Нэвтрэх нэр</th><th class="num">Дээж</th><th class="num">Хариу гарсан</th><th></th></tr></thead><tbody id="cRows"></tbody></table></div>
    <div class="pager"><span>Эхний 300 үр дүнг харуулж байна</span></div></div>`;
  const load = async () => {
    const rows = await api(`/api/clients?q=${encodeURIComponent($('#cQ').value)}`);
    $('#cRows').innerHTML =
      rows
        .map(
          (c) => `<tr><td><div class="strong">${esc(c.name)}</div><div class="sub">${esc(c.contact || '')}</div></td><td>${esc(c.kind)}</td><td class="strong">${esc(c.username)}</td>
        <td class="num">${fmt(c.samples)}</td><td class="num">${fmt(c.released)}</td>
        <td class="row" style="justify-content:flex-end"><button class="btn ghost sm" data-samples="${c.id}">Дээжүүд</button><button class="btn ghost sm" data-edit="${c.id}">Засах</button><a class="btn ghost sm" href="#/messages/${c.id}">Мессеж</a><button class="btn secondary sm" data-reset="${c.id}">Код шинэчлэх</button></td></tr>`
        )
        .join('') || '<tr><td colspan="6" class="empty">Олдсонгүй</td></tr>';
    $$('[data-samples]').forEach((b) => (b.onclick = () => ((sampleFilters.clientId = b.dataset.samples), (location.hash = `#/samples?client=${b.dataset.samples}`))));
    $$('[data-reset]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (!confirm('Шинэ код үүсгэх үү? Хуучин код ажиллахаа болино.')) return;
          const r = await api(`/api/clients/${b.dataset.reset}/reset-code`, { method: 'POST' });
          credModal('Шинэ нэвтрэх код', r);
        })
    );
    $$('[data-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          const c = rows.find((x) => String(x.id) === b.dataset.edit);
          openModal(`<div class="modal-head"><div><div class="eyebrow">Харилцагч</div><h2>Засах</h2></div><button class="close" data-close>×</button></div>
          <form id="ceForm"><div class="formgrid"><div class="field full"><label>Нэр</label><input name="name" value="${esc(c.name)}"></div>
          <div class="field"><label>Нэвтрэх нэр</label><input name="username" value="${esc(c.username)}"></div><div class="field" style="grid-column:span 2"><label>Регистр / утас</label><input name="contact" value="${esc(c.contact || '')}"></div>
          <div class="field full"><label>Имэйл (мессежийн мэдэгдэл авах)</label><input name="email" type="email" value="${esc(c.email || '')}" placeholder="name@example.com"></div></div>
          <div class="actions"><button type="button" class="btn ghost" data-close>Болих</button><button class="btn">Хадгалах</button></div></form>`);
          $('#ceForm').onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api(`/api/clients/${c.id}`, { method: 'PUT', json: Object.fromEntries(new FormData(e.target)) });
              closeModal();
              toast('Хадгалагдлаа');
              load();
            } catch (ex) {
              toast(ex.message);
            }
          };
        })
    );
  };
  let t;
  $('#cQ').oninput = () => {
    clearTimeout(t);
    t = setTimeout(load, 250);
    // Хайлт хийсэн бол зөвхөн тохирох харилцагчдыг татна
    const q = $('#cQ').value.trim();
    $('#credDownload').href = `/api/clients/credentials.xlsx${q ? `?q=${encodeURIComponent(q)}` : ''}`;
    $('#credDownload').lastChild.textContent = q ? ' Хайлтын үр дүнг татах' : ' Нэвтрэх мэдээлэл татах';
  };
  // Код нь сэргээгдэхгүй харилцагч байвал анхааруулж, нэг товчоор шинэчлэх
  const refreshMissing = async () => {
    const { missing } = await api('/api/clients/credentials/summary');
    $('#credMissing').innerHTML = missing
      ? `<button class="btn danger sm" id="resetMissing" title="Эдгээр харилцагчийн кодыг сэргээх боломжгүй">${missing} харилцагчийн код алга — шинэчлэх</button>`
      : '';
    if ($('#resetMissing'))
      $('#resetMissing').onclick = async () => {
        if (!confirm(`${missing} харилцагчид шинэ код үүсгэх үү? Тэдний хуучин код (хэрэв байсан бол) ажиллахаа болино.`)) return;
        const r = await api('/api/clients/credentials/reset-missing', { method: 'POST' });
        toast(`${r.reset} харилцагчийн код шинэчлэгдлээ. Одоо татаж аваарай.`);
        refreshMissing();
      };
  };
  refreshMissing();
  $('#newClient').onclick = () => {
    openModal(`<div class="modal-head"><div><div class="eyebrow">Харилцагч</div><h2>Шинэ харилцагч</h2></div><button class="close" data-close>×</button></div>
    <form id="ncForm"><div class="formgrid"><div class="field full"><label>Нэр</label><input name="name" required></div>
    <div class="field"><label>Төрөл</label><select name="kind"><option>ААНБ</option><option>ХЦА</option></select></div><div class="field" style="grid-column:span 2"><label>Регистр / утас</label><input name="contact"></div></div>
    <div class="actions"><button type="button" class="btn ghost" data-close>Болих</button><button class="btn">Үүсгэх</button></div></form>`);
    $('#ncForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api('/api/clients', { method: 'POST', json: Object.fromEntries(new FormData(e.target)) });
        credModal('Харилцагч үүслээ', r);
        load();
      } catch (ex) {
        toast(ex.message);
      }
    };
  };
  await load();
}
function credModal(title, r) {
  openModal(`<div class="modal-head"><div><div class="eyebrow">Нэвтрэх эрх</div><h2>${esc(title)}</h2></div><button class="close" data-close>×</button></div>
  <div class="cred"><b>${esc(r.name)}</b><br><br>Нэвтрэх нэр: <code>${esc(r.username)}</code> &nbsp; Код: <code>${esc(r.code)}</code></div>
  <div class="note">Энэ кодыг зөвхөн одоо харуулна. Харилцагчид найдвартай замаар дамжуулна уу.</div>
  <div class="actions"><button class="btn" data-close>Ойлголоо</button></div>`);
}

// ================= Хэрэглэгч: Миний шинжилгээ =================
async function viewMy() {
  page().innerHTML = '<div class="empty">Ачаалж байна…</div>';
  const [stats, list] = await Promise.all([api('/api/stats'), api('/api/samples?limit=500')]);
  const t = stats.totals;
  page().innerHTML = `
  <div class="heading"><div><div class="eyebrow">Сайн байна уу, ${esc(ME.name)}</div><h1>Шинжилгээний хариугаа хараарай</h1></div></div>
  <div class="banner"><div><h2>Аюулгүй хүнс, цэвэр ус — бидний тэргүүлэх зорилго</h2><p>Хариугаа нээгээд AI тайлбарлагчаас энгийн тайлбар, дараагийн алхмын зөвлөгөө аваарай.</p>
    ${list.rows.find((r) => r.status === 'Хариу гарсан') ? `<button class="btn sm" onclick="location.hash='#/sample/${list.rows.find((r) => r.status === 'Хариу гарсан').id}'">${icon('sparkle')} Сүүлийн хариуг тайлбарлуулах</button>` : '<span class="pill progress">◔ Хариу гармагц энд харагдана</span>'}</div><div class="art">${LAB_ART}</div></div>
  <div class="stats">
    <div class="stat"><div class="label">▤ Нийт дээж</div><strong>${fmt(t.total)}</strong><small>Бүртгэгдсэн</small></div>
    <div class="stat"><div class="label">✓ Хариу гарсан</div><strong>${fmt(t.released)}</strong><small>Харах боломжтой</small></div>
    <div class="stat"><div class="label">◔ Хүлээгдэж буй</div><strong>${fmt((t.received || 0) + (t.in_progress || 0))}</strong><small>Шинжилгээ хийгдэж байна</small></div>
    <div class="stat"><div class="label"><span style="color:var(--critical)">✕</span> Стандарт хангаагүй</div><strong>${fmt(t.fail)}</strong><small>${fmt(t.pass)} дээж хангасан</small></div>
  </div>
  <div class="${stats.byCategory.length > 1 ? 'grid2' : ''}">
    <div><div class="section-title"><h2>Миний дээжүүд</h2><span class="sub">Дээр нь дарж хариугаа нээнэ</span></div>
      <div class="items">${list.rows.map((r) => `<div class="item" data-id="${r.id}" role="button" tabindex="0"><span class="ic ${r.compliance === 'fail' ? 'bad' : r.status === 'Хариу гарсан' ? '' : 'warm'}">${catIcon(r.category)}</span>
        <div><b>${esc(r.name || r.category)}</b><div class="sub">${esc(r.reg_no)} · ${esc(r.received_date || monthName(r.month))}</div>
        <div class="row" style="gap:6px">${statusPill(r.status)}${r.status === 'Хариу гарсан' ? compliancePill(r.compliance) : ''}${r.status === 'Хариу гарсан' ? `<a class="pill progress pdf-link" href="/api/samples/${r.id}/report.pdf" title="PDF татах">${icon('download')} PDF</a>` : ''}</div></div></div>`).join('') || '<div class="card empty">Бүртгэлтэй дээж алга.</div>'}</div></div>
    ${stats.byCategory.length > 1 ? '<div class="card"><div class="card-title"><div><h2>Ангиллаар</h2><p>Дээжийн тоо</p></div></div><div id="myCat"></div></div>' : ''}
  </div>`;
  $$('.item[data-id]').forEach((it) => {
    it.onclick = (e) => {
      if (e.target.closest('.pdf-link')) return; // PDF холбоос дарахад хуудас солигдохгүй
      location.hash = `#/sample/${it.dataset.id}`;
    };
    it.onkeydown = (e) => e.key === 'Enter' && it.click();
  });
  if ($('#myCat')) hbars($('#myCat'), stats.byCategory);
}

// ================= Шинжилгээний тайлан (жил / улирал / сар) =================
const reportState = { type: 'year', year: null, q: Math.floor(new Date().getMonth() / 3) + 1, m: new Date().getMonth() + 1 };
async function viewReports() {
  const { years } = await api('/api/reports/years');
  if (!reportState.year || !years.includes(reportState.year)) reportState.year = years[0];
  page().innerHTML = `
  <div class="heading"><div><div class="eyebrow">Дата анализ</div><h1>Шинжилгээний тайлан</h1><p>Жил, улирал, сараар дүн шинжилгээ хийж Excel, PDF, PowerPoint хэлбэрээр татна.</p></div></div>
  <div class="card report-bar">
    <div class="seg report-seg">${[['year', 'Жилээр'], ['quarter', 'Улирлаар'], ['month', 'Сараар']].map(([k, l]) => `<button type="button" data-type="${k}" class="${reportState.type === k ? 'active' : ''}">${l}</button>`).join('')}</div>
    <select id="rYear">${years.map((y) => `<option value="${y}" ${y === reportState.year ? 'selected' : ''}>${y} он</option>`).join('')}</select>
    <select id="rQ" class="${reportState.type === 'quarter' ? '' : 'hidden'}">${['I', 'II', 'III', 'IV'].map((r, i) => `<option value="${i + 1}" ${i + 1 === reportState.q ? 'selected' : ''}>${r} улирал</option>`).join('')}</select>
    <select id="rM" class="${reportState.type === 'month' ? '' : 'hidden'}">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === reportState.m ? 'selected' : ''}>${i + 1}-р сар</option>`).join('')}</select>
    <div class="row" style="margin-left:auto;gap:8px" id="rDownloads"></div>
  </div>
  <div id="rBody"><div class="empty">Ачаалж байна…</div></div>`;
  const qs = () => new URLSearchParams({ type: reportState.type, year: reportState.year, q: reportState.q, m: reportState.m }).toString();
  const load = async () => {
    $('#rQ').classList.toggle('hidden', reportState.type !== 'quarter');
    $('#rM').classList.toggle('hidden', reportState.type !== 'month');
    $$('.report-seg button').forEach((b) => b.classList.toggle('active', b.dataset.type === reportState.type));
    $('#rDownloads').innerHTML = [['xlsx', 'Excel'], ['pdf', 'PDF'], ['pptx', 'PowerPoint']]
      .map(([f, l]) => `<a class="btn ${f === 'xlsx' ? '' : 'ghost'} sm" href="/api/reports/export.${f}?${qs()}">${icon('download')} ${l}</a>`).join('');
    $('#rBody').innerHTML = '<div class="empty">Ачаалж байна…</div>';
    const R = await api(`/api/reports/summary?${qs()}`);
    renderReport(R);
  };
  $$('.report-seg button').forEach((b) => (b.onclick = () => ((reportState.type = b.dataset.type), load())));
  $('#rYear').onchange = (e) => ((reportState.year = Number(e.target.value)), load());
  $('#rQ').onchange = (e) => ((reportState.q = Number(e.target.value)), load());
  $('#rM').onchange = (e) => ((reportState.m = Number(e.target.value)), load());
  await load();
}

function renderReport(R) {
  const T = R.totals;
  const delta = (cur, prev) => {
    if (!prev) return '<span class="sub">өмнөх үед өгөгдөл алга</span>';
    const d = Math.round(((cur - prev) / prev) * 100);
    return `<span class="delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}%</span> <span class="sub">өмнөх үе ${fmt(prev)}</span>`;
  };
  const trendTitle = R.period.type === 'month' ? '7 хоногоор' : 'сараар';
  $('#rBody').innerHTML = `
  <div class="section-title"><h2>${esc(R.period.label)}</h2><span class="sub">${esc(R.period.from)} — ${esc(R.period.to)} · харьцуулалт: ${esc(R.prev.label)}</span></div>
  <div class="stats">
    <div class="stat"><div class="label">▤ Хүлээн авсан</div><strong>${fmt(T.total)}</strong><small>${delta(T.total, R.prev.total)}</small></div>
    <div class="stat"><div class="label">✓ Хариу гарсан</div><strong>${fmt(T.released)}</strong><small>${T.releasedRate}% нь</small></div>
    <div class="stat"><div class="label">◔ Хүлээгдэж буй</div><strong>${fmt(T.pending)}</strong><small>&nbsp;</small></div>
    <div class="stat"><div class="label"><span style="color:var(--good)">✓</span> Хангасан</div><strong>${fmt(T.pass)}</strong><small>&nbsp;</small></div>
    <div class="stat"><div class="label"><span style="color:var(--critical)">✕</span> Хангаагүй</div><strong>${fmt(T.fail)}</strong><small>${T.failRate}% (дүгнэгдсэнээс)</small></div>
    <div class="stat"><div class="label">⏱ Дундаж хугацаа</div><strong>${T.turnaround ?? '—'}</strong><small>${T.turnaround != null ? 'өдөр' : '&nbsp;'}</small></div>
  </div>
  <div class="grid2">
    <div class="card"><div class="card-title"><div><h2>Хүлээн авсан ба хариу гарсан — ${trendTitle}</h2><p>Баганыг заахад дэлгэрэнгүй</p></div><button class="linkbtn" id="trendTbl">Хүснэгтээр харах</button></div><div id="chTrend"></div></div>
    <div class="card"><div class="card-title"><div><h2>Ангиллаар</h2><p>Хүлээн авсан дээж</p></div></div><div id="chCatR"></div></div>
  </div>
  ${R.quarters ? `<div class="card"><div class="card-title"><div><h2>Улирлаар</h2><p>Хүлээн авсан дээж</p></div></div><div id="chQ"></div></div>` : ''}
  <div class="grid2e">
    <div class="card"><div class="card-title"><div><h2>Шинжилгээний төрөл</h2></div></div><div id="chAn"></div>
      <div class="card-title" style="margin-top:16px"><div><h2>Харилцагчийн төрөл</h2></div></div><div id="chKindR"></div></div>
    <div class="card"><div class="card-title"><div><h2>Ангиллын нийцэл</h2><p>Стандарт хангаагүй хувь</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Ангилал</th><th class="num">Дээж</th><th class="num">Хангасан</th><th class="num">Хангаагүй</th><th class="num">%</th></tr></thead><tbody>
      ${R.byCategory.map((c) => `<tr><td class="strong">${esc(c.key)}</td><td class="num">${fmt(c.total)}</td><td class="num">${fmt(c.pass)}</td><td class="num">${fmt(c.fail)}</td><td class="num">${c.failRate}%</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Өгөгдөл алга</td></tr>'}
      </tbody></table></div></div>
  </div>
  <div class="grid2e">
    <div class="card"><div class="card-title"><div><h2>Топ харилцагчид</h2></div></div>
      <div class="table-wrap"><table><thead><tr><th>Харилцагч</th><th>Төрөл</th><th class="num">Дээж</th><th class="num">Хангаагүй</th></tr></thead><tbody>
      ${R.topClients.map((c) => `<tr><td class="strong">${esc(c.name)}</td><td>${esc(c.kind)}</td><td class="num">${fmt(c.n)}</td><td class="num">${fmt(c.fail)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Өгөгдөл алга</td></tr>'}
      </tbody></table></div></div>
    <div class="card"><div class="card-title"><div><h2>Стандарт хангаагүй дээжүүд (${R.failedSamples.length})</h2><p>Эхний 15</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Бүртгэлийн №</th><th>Харилцагч</th><th>Хангаагүй үзүүлэлт</th></tr></thead><tbody>
      ${R.failedSamples.slice(0, 15).map((f) => `<tr><td class="strong">${esc(f.reg_no)}</td><td>${esc(f.client)}</td><td>${esc(f.failed || '—')}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Хангаагүй дээж алга</td></tr>'}
      </tbody></table></div></div>
  </div>`;
  groupedColumns($('#chTrend'), R.trend);
  $('#trendTbl').onclick = (e) => {
    const t = $('#chTrend [data-table]'), p = $('#chTrend [data-plot]');
    const show = t.classList.contains('hidden');
    t.classList.toggle('hidden', !show);
    p.classList.toggle('hidden', show);
    e.target.textContent = show ? 'Графикаар харах' : 'Хүснэгтээр харах';
  };
  hbars($('#chCatR'), R.byCategory.map((c) => ({ key: c.key, n: c.total })));
  if (R.quarters) hbars($('#chQ'), R.quarters.map((q) => ({ key: q.label, n: q.total })));
  hbars($('#chAn'), R.byAnalysis);
  hbars($('#chKindR'), R.byKind);
}

/** Бүлэгчилсэн багана: хүлээн авсан (цэнхэр) ба хариу гарсан (аква) — палитрын 1, 3-р өнгө */
function groupedColumns(el, rows) {
  const series = [['total', 'Хүлээн авсан', 'var(--s1)'], ['released', 'Хариу гарсан', 'var(--s3)']];
  const W = 660, H = 260, L = 40, R = 8, T = 18, B = 34;
  const max = Math.max(1, ...rows.flatMap((r) => series.map(([k]) => r[k])));
  const step = niceStep(max);
  const yMax = Math.ceil(max / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / yMax);
  const band = (W - L - R) / rows.length;
  const bw = Math.min(18, (band * 0.7) / 2);
  let svg = '';
  for (let v = 0; v <= yMax; v += step) svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  rows.forEach((r, i) => {
    const cx = L + band * i + band / 2;
    series.forEach(([k, name, color], si) => {
      const v = r[k];
      const x = cx - bw - 1 + si * (bw + 2);
      const h = Math.max(y(0) - y(v), v ? 1 : 0);
      const rr = Math.min(3, h);
      if (h > 0) svg += `<path d="M${x},${y(0)} V${y(0) - h + rr} Q${x},${y(0) - h} ${x + rr},${y(0) - h} H${x + bw - rr} Q${x + bw},${y(0) - h} ${x + bw},${y(0) - h + rr} V${y(0)} Z" fill="${color}" data-tip="${esc(`<b>${esc(r.label)} · ${name}</b>${fmt(v)}`)}"/>`;
    });
    svg += `<text x="${cx}" y="${H - 14}" text-anchor="middle">${esc(r.label.replace('-р сар', '').replace('-р 7 хоног', ' 7х'))}</text>`;
  });
  const legend = series.map(([, n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('');
  const table = `<div class="table-wrap hidden" data-table><table><thead><tr><th>Үе</th><th class="num">Хүлээн авсан</th><th class="num">Хариу гарсан</th><th class="num">Хангасан</th><th class="num">Хангаагүй</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${fmt(r.total)}</td><td class="num">${fmt(r.released)}</td><td class="num">${fmt(r.pass)}</td><td class="num">${fmt(r.fail)}</td></tr>`).join('')}</tbody></table></div>`;
  el.innerHTML = `<div class="legend">${legend}</div><div class="chart" data-plot><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Хүлээн авсан ба хариу гарсан дээж">${svg}</svg></div>${table}`;
}

// ================= Бланкны тохиргоо (сорилтын дүнгийн хуудас) =================
const IMAGE_LABELS = {
  mnas: ['Итгэмжлэлийн лого (зүүн дээд)', 'MNAS лого'],
  emblem: ['Байгууллагын сүлд (баруун дээд)', 'Хил хамгаалах сүлд'],
  stamp: ['Тамга', 'Тунгалаг дэвсгэртэй PNG санал болгоно'],
  sig1: ['Гарын үсэг 1', ''], sig2: ['Гарын үсэг 2', ''], sig3: ['Гарын үсэг 3', ''], sig4: ['Гарын үсэг 4', ''], sig5: ['Гарын үсэг 5', ''],
};
async function viewReportSettings() {
  const { settings: S, images } = await api('/api/settings/report');
  const lines = (a) => esc((a || []).join('\n'));
  const signerRow = (x = {}) => `<tr>
    <td><select data-k="group"><option value="performed" ${x.group !== 'reviewed' ? 'selected' : ''}>Шинжилгээ хийсэн</option><option value="reviewed" ${x.group === 'reviewed' ? 'selected' : ''}>Хянасан</option></select></td>
    <td><input data-k="position" value="${esc(x.position || '')}" placeholder="ХИМИЙН ШИНЖЭЭЧ,"></td>
    <td><input data-k="rank" value="${esc(x.rank || '')}" placeholder="АХМАД"></td>
    <td><input data-k="name" value="${esc(x.name || '')}" placeholder="О.ДАВААСАМБУУ"></td>
    <td><select data-k="sig"><option value="">— Гарын үсэггүй</option>${[1, 2, 3, 4, 5].map((n) => `<option value="sig${n}" ${x.sig === 'sig' + n ? 'selected' : ''}>Гарын үсэг ${n}</option>`).join('')}</select></td>
    <td><button type="button" class="btn ghost sm" data-del title="Устгах">✕</button></td></tr>`;
  page().innerHTML = `
  <div class="heading"><div><div class="eyebrow">Сорилтын дүнгийн хуудас</div><h1>Бланкны тохиргоо</h1><p>Харилцагчийн татах PDF хариуны толгой, гарын үсэг зурагчид, тамга, лого.</p></div>
    <div class="row"><a class="btn ghost" href="/api/settings/report/preview.pdf" target="_blank" rel="noopener">${icon('doc')} Жишээ PDF харах</a></div></div>
  <form id="rsForm">
    <div class="card"><div class="card-title"><h2>Толгойн бичвэр</h2></div>
      <div class="formgrid">
        <div class="field"><label>Байгууллага (мөр бүр тусдаа)</label><textarea name="orgLines" rows="3">${lines(S.orgLines)}</textarea></div>
        <div class="field"><label>Англи нэр</label><textarea name="orgEnglish" rows="3">${lines(S.orgEnglish)}</textarea></div>
        <div class="field"><label>Хаяг, холбоо барих</label><textarea name="contactLines" rows="4">${lines(S.contactLines)}</textarea></div>
        <div class="field"><label>Гарчиг</label><textarea name="title" rows="2">${lines(S.title)}</textarea></div>
        <div class="field"><label>Гарчиг (англи)</label><input name="titleEnglish" value="${esc(S.titleEnglish || '')}"></div>
        <div class="field"><label>Хөлийн анхааруулга</label><textarea name="footer" rows="2">${lines(S.footer)}</textarea></div>
      </div></div>
    <div class="card"><div class="card-title"><div><h2>Гарын үсэг зурагчид</h2><p>PDF-ийн доод хэсэгт гарна. Гарын үсгийн зургийг доороос оруулж, энд холбоно.</p></div><button type="button" class="btn ghost sm" id="addSigner">+ Мөр нэмэх</button></div>
      <div class="formgrid" style="margin-bottom:12px">
        <div class="field"><label>"Шинжилгээ хийсэн" гарчиг</label><input name="performedLabel" value="${esc(S.performedLabel || '')}"></div>
        <div class="field"><label>"Хянасан" гарчиг</label><input name="reviewedLabel" value="${esc(S.reviewedLabel || '')}"></div>
      </div>
      <div class="table-wrap"><table class="res-editor"><thead><tr><th>Бүлэг</th><th>Албан тушаал</th><th>Цол</th><th>Нэр</th><th>Гарын үсэг</th><th></th></tr></thead><tbody id="signerRows">${(S.signers || []).map(signerRow).join('')}</tbody></table></div>
      <label class="row" style="gap:8px;margin-top:14px;font-weight:700;font-size:13px"><input type="checkbox" name="stampOnReleased" ${S.stampOnReleased !== false ? 'checked' : ''} style="width:18px;height:18px"> Тамга, гарын үсгийг зөвхөн "Хариу гарсан" (баталгаажсан) дээжийн PDF-д тавих</label>
    </div>
    <div class="actions" style="margin:-4px 0 18px"><button type="button" class="btn ghost" id="rsReset">Анхдагч руу буцаах</button><button class="btn">Хадгалах</button></div>
  </form>
  <div class="card"><div class="card-title"><div><h2>Лого, тамга, гарын үсэг</h2><p>PNG эсвэл JPG, 3 MB хүртэл. Тамга, гарын үсгийг зөвхөн албан ёсоор зөвшөөрөгдсөн, цэвэр хувилбараар (сканердсан, тунгалаг дэвсгэртэй PNG) оруулна уу.</p></div></div>
    <div class="img-grid">${Object.keys(IMAGE_LABELS).map((k) => `
      <div class="img-card" data-key="${k}">
        <div class="img-prev">${images[k]?.present ? `<img src="/api/settings/report/image/${k}?t=${Date.now()}" alt="">` : '<span class="sub">Оруулаагүй</span>'}</div>
        <b>${esc(IMAGE_LABELS[k][0])}</b><div class="sub">${images[k]?.present && !images[k]?.uploaded ? 'Анхдагч (зурагнаас тайрсан)' : esc(IMAGE_LABELS[k][1])}</div>
        <div class="row" style="gap:6px;margin-top:8px"><label class="btn secondary sm" style="cursor:pointer">Оруулах<input type="file" accept="image/png,image/jpeg" hidden></label>
        ${images[k]?.uploaded ? '<button type="button" class="btn danger sm" data-remove>Устгах</button>' : ''}</div>
      </div>`).join('')}</div></div>`;

  const tbody = $('#signerRows');
  const bindDel = () => $$('[data-del]', tbody).forEach((b) => (b.onclick = () => b.closest('tr').remove()));
  bindDel();
  $('#addSigner').onclick = () => {
    tbody.insertAdjacentHTML('beforeend', signerRow({ group: 'performed' }));
    bindDel();
  };
  $('#rsForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = {
      orgLines: f.orgLines.value, orgEnglish: f.orgEnglish.value, contactLines: f.contactLines.value, title: f.title.value,
      titleEnglish: f.titleEnglish.value, footer: f.footer.value, performedLabel: f.performedLabel.value, reviewedLabel: f.reviewedLabel.value,
      stampOnReleased: f.stampOnReleased.checked,
      signers: $$('tr', tbody).map((tr) => Object.fromEntries($$('[data-k]', tr).map((i) => [i.dataset.k, i.value]))),
    };
    try {
      await api('/api/settings/report', { method: 'PUT', json: body });
      toast('Бланкны тохиргоо хадгалагдлаа');
    } catch (ex) {
      toast(ex.message);
    }
  };
  $('#rsReset').onclick = async () => {
    if (!confirm('Бланкны бичвэр, гарын үсэг зурагчдыг анхдагч руу буцаах уу? (Оруулсан зургууд хэвээр үлдэнэ)')) return;
    await api('/api/settings/report/reset', { method: 'POST' });
    toast('Анхдагч руу буцлаа');
    viewReportSettings();
  };
  $$('.img-card').forEach((card) => {
    const key = card.dataset.key;
    $('input[type=file]', card).onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        await api(`/api/settings/report/image/${key}`, { method: 'POST', body: await file.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } });
        toast('Зураг оруулагдлаа');
        viewReportSettings();
      } catch (ex) {
        toast(ex.message);
      }
    };
    const rm = $('[data-remove]', card);
    if (rm)
      rm.onclick = async () => {
        if (!confirm('Энэ зургийг устгах уу?')) return;
        await api(`/api/settings/report/image/${key}`, { method: 'DELETE' });
        viewReportSettings();
      };
  });
}

// ================= Мессеж (админ ↔ харилцагч) =================
let msgTimer = null;
let activeThread = null; // { clientId|null, el, lastId, reload }
const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('mn-MN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
};
async function refreshBadge() {
  try {
    const { unread } = await api('/api/messages/unread');
    const b = $('#msgBadge');
    if (b) {
      b.textContent = unread > 99 ? '99+' : unread;
      b.classList.toggle('hidden', !unread);
    }
  } catch {}
}
function startMessagePolling() {
  clearInterval(msgTimer);
  refreshBadge();
  msgTimer = setInterval(() => {
    if (document.hidden) return;
    refreshBadge();
    activeThread?.reload(true);
  }, 12000);
}

function bubble(m, mine) {
  const who = m.sender === 'admin' ? m.admin_name || 'Лаборатори' : '';
  return `<div class="dm ${mine ? 'mine' : 'theirs'}" data-id="${m.id}">
    ${m.sample_reg_no ? `<a class="dm-tag" href="#/sample/${m.sample_id}">${icon('flask')} ${esc(m.sample_reg_no)}${m.sample_name ? ' · ' + esc(m.sample_name) : ''}</a>` : ''}
    <div class="dm-body">${esc(m.body)}</div>
    <div class="dm-meta">${who && !mine ? esc(who) + ' · ' : ''}${fmtTime(m.created_at)}${mine ? (m.read_at ? ' · ✓✓ Уншсан' : ' · ✓ Илгээсэн') : ''}</div></div>`;
}

/** Ярианы цонх. clientId == null бол харилцагчийн өөрийн яриа */
function mountThread(el, { clientId = null, title, subtitle, samples = [], presetSample = '' }) {
  const isAdmin = ME.role === 'admin';
  const url = isAdmin ? `/api/messages/${clientId}` : '/api/messages';
  el.innerHTML = `<div class="thread">
    <header class="thread-head"><div class="avatar">${esc((title || '?').trim().charAt(0).toUpperCase())}</div><div><b>${esc(title)}</b><small>${esc(subtitle || '')}</small></div></header>
    <div class="thread-msgs"><div class="empty">Ачаалж байна…</div></div>
    <form class="thread-form">
      ${samples.length ? `<select name="sample_id" title="Дээжтэй холбох"><option value="">Дээж сонгох (заавал биш)</option>${samples.map((x) => `<option value="${x.id}" ${String(x.id) === String(presetSample) ? 'selected' : ''}>${esc(x.reg_no)} · ${esc(x.name || '')}</option>`).join('')}</select>` : ''}
      <div class="row" style="flex-wrap:nowrap"><textarea name="body" rows="2" maxlength="2000" placeholder="${isAdmin ? 'Харилцагчид мессеж бичих…' : 'Лабораторид мессеж бичих…'}" required></textarea>
      <button class="btn" aria-label="Илгээх">${icon('send')}</button></div>
    </form></div>`;
  const box = $('.thread-msgs', el);
  let lastId = 0;
  let lastSig = '';
  const render = (msgs) => {
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = msgs.length
      ? msgs.map((m) => bubble(m, (m.sender === 'admin') === isAdmin)).join('')
      : `<div class="empty">${isAdmin ? 'Энэ харилцагчтай мессеж алга. Эхний мессежээ бичээрэй.' : 'Лабораторид асуулт, хүсэлтээ бичиж үлдээгээрэй. Ажилтан хариу бичихэд энд харагдана.'}</div>`;
    if (atBottom || !lastId) box.scrollTop = box.scrollHeight;
    lastId = msgs.at(-1)?.id || 0;
  };
  const reload = async (quiet) => {
    const data = await api(url);
    const msgs = data.messages;
    // Шинэ мессеж эсвэл "уншсан" төлөв өөрчлөгдсөн үед л дахин зурна
    const sig = msgs.map((m) => m.id + (m.read_at ? 'r' : '')).join(',');
    if (quiet && sig === lastSig) return;
    lastSig = sig;
    render(msgs);
    refreshBadge();
  };
  activeThread = { clientId, reload: (q) => reload(q).catch(() => {}) };
  const form = $('.thread-form', el);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form));
    if (!fd.body.trim()) return;
    const btn = $('.btn', form);
    btn.disabled = true;
    try {
      await api(url, { method: 'POST', json: { body: fd.body, sample_id: fd.sample_id || null } });
      form.body.value = '';
      if (form.sample_id) form.sample_id.value = '';
      await reload();
      box.scrollTop = box.scrollHeight;
    } catch (ex) {
      toast(ex.message);
    }
    btn.disabled = false;
    form.body.focus();
  };
  form.body.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  return reload();
}

// Имэйл мэдэгдлийн тохиргоо
async function mountNotifySettings(el) {
  const st = await api('/api/notify-settings');
  const admin = ME.role === 'admin';
  el.innerHTML = `<form class="card notify-card" id="notifyForm">
    <div class="ic">${icon('chat')}</div>
    <div style="flex:1;min-width:220px"><b>Имэйл мэдэгдэл</b><div class="sub">${admin ? 'Харилцагч мессеж бичихэд энэ хаяг руу мэдэгдэл очно.' : 'Лаборатори мессеж бичихэд энэ хаяг руу мэдэгдэл очно.'}${st.mail_enabled ? '' : ' <b style="color:#c2393a">(Сервер дээр имэйл илгээх тохиргоо хийгдээгүй байна.)</b>'}${!st.recipient_configured ? ` <b style="color:#c2393a">(Хүлээн авагчийн имэйл тохируулаагүй тул мэдэгдэл очихгүй.)</b>` : ''}</div></div>
    <input name="email" type="email" placeholder="name@example.com" value="${esc(st.email)}" style="min-width:240px">
    <label class="row" style="gap:6px;font-size:13px;font-weight:700"><input type="checkbox" name="notify_email" ${st.notify_email ? 'checked' : ''}> Мэдэгдэл авах</label>
    <button class="btn sm">Хадгалах</button></form>`;
  $('#notifyForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api('/api/notify-settings', { method: 'PUT', json: { email: f.email.value, notify_email: f.notify_email.checked } });
      toast('Мэдэгдлийн тохиргоо хадгалагдлаа');
    } catch (ex) {
      toast(ex.message);
    }
  };
}

async function viewClientMessages() {
  const presetSample = new URLSearchParams(location.hash.split('?')[1] || '').get('sample') || '';
  const list = await api('/api/samples?limit=200');
  page().innerHTML = `<div class="heading"><div><div class="eyebrow">Лабораторитой холбогдох</div><h1>Мессеж</h1><p>Асуулт, хүсэлтээ бичиж үлдээвэл лабораторийн ажилтан хариу бичнэ.</p></div></div><div class="card dm-card" id="threadBox"></div><div id="notifyBox"></div>`;
  mountNotifySettings($('#notifyBox'));
  await mountThread($('#threadBox'), { title: 'Лаборатори', subtitle: 'Хилийн цэргийн лаборатори', samples: list.rows, presetSample });
}

async function viewInbox(clientId) {
  const presetSample = new URLSearchParams(location.hash.split('?')[1] || '').get('sample') || '';
  page().innerHTML = `<div class="heading"><div><div class="eyebrow">Харилцагчидтай холбогдох</div><h1>Мессеж</h1><p>Харилцагчдын бичсэн мессеж, хариу.</p></div></div>
  <div class="inbox">
    <aside class="card inbox-list">
      <div class="search" style="margin-bottom:10px">${icon('search')}<input id="inboxQ" placeholder="Харилцагч хайх / шинэ яриа эхлэх…" style="width:100%"></div>
      <div id="threads"><div class="empty">Ачаалж байна…</div></div>
    </aside>
    <section class="card dm-card" id="threadBox"><div class="empty" style="padding:80px 20px">${icon('chat')}<br>Зүүн талаас яриа сонгоно уу.</div></section>
  </div><div id="notifyBox"></div>`;
  mountNotifySettings($('#notifyBox'));
  const renderThreads = (rows, isSearch) => {
    $('#threads').innerHTML =
      rows
        .map(
          (t) => `<a class="th-item ${String(t.client_id ?? t.id) === String(clientId) ? 'active' : ''}" href="#/messages/${t.client_id ?? t.id}">
        <div class="avatar">${esc(t.name.trim().charAt(0).toUpperCase())}</div>
        <div class="th-main"><div class="th-top"><b>${esc(t.name)}</b>${t.last_at ? `<small>${fmtTime(t.last_at)}</small>` : ''}</div>
        <div class="th-sub">${isSearch ? `${esc(t.kind)} · ${esc(t.username)}` : `${t.last_sender === 'admin' ? 'Та: ' : ''}${esc(t.last_body.slice(0, 60))}`}</div></div>
        ${t.unread ? `<span class="badge">${t.unread}</span>` : ''}</a>`
        )
        .join('') || `<div class="empty">${isSearch ? 'Олдсонгүй' : 'Мессеж алга. Дээрээс харилцагч хайж яриа эхлүүлнэ үү.'}</div>`;
  };
  const loadThreads = async () => renderThreads(await api('/api/messages/threads'), false);
  await loadThreads();
  let t;
  $('#inboxQ').oninput = (e) => {
    clearTimeout(t);
    const q = e.target.value.trim();
    t = setTimeout(async () => (q ? renderThreads(await api(`/api/clients?q=${encodeURIComponent(q)}`), true) : loadThreads()), 250);
  };
  if (clientId) {
    const info = await api(`/api/messages/${encodeURIComponent(clientId)}`);
    await mountThread($('#threadBox'), {
      clientId: info.client.id,
      title: info.client.name,
      subtitle: `${info.client.kind} · ${info.client.username}${info.client.contact ? ' · ' + info.client.contact : ''}`,
      samples: info.samples,
      presetSample,
    });
    const inner = activeThread.reload;
    activeThread.reload = (q) => (inner(q), $('#inboxQ').value ? null : loadThreads().catch(() => {}));
    loadThreads();
  }
}

// ================= Чатбот (n8n) =================
function mountChatbot() {
  $('#chatbot')?.remove();
  const admin = ME.role === 'admin';
  const chips = admin
    ? ['Энэ сарын ачааллыг дүгнэ', 'Стандарт хангаагүй дээжүүдийг жагсаа', 'Ундны усны дээжийн явц ямар байна?', 'Хариу хүлээгдэж буй дээж хэд байна?']
    : ['Миний хариу гарсан уу?', 'Хариугаа тайлбарлаж өгөөч', 'Дараа нь юу хийх вэ?', 'Дахин дээж яаж өгөх вэ?'];
  const box = document.createElement('div');
  box.id = 'chatbot';
  box.innerHTML = `
    <button class="cb-fab" aria-label="Чатбот нээх">${icon('sparkle')}<span>Туслах</span></button>
    <section class="cb-panel hidden" role="dialog" aria-label="Чатбот">
      <header class="cb-head"><div class="spark">${icon('sparkle')}</div><div><strong>Лаб туслах</strong><small>${admin ? 'Админы туслах · бүх бүртгэлээс хайна' : 'Таны дээж, хариуны талаар асуугаарай'}</small></div><button class="close" aria-label="Хаах">×</button></header>
      <div class="cb-msgs"><div class="msg assistant">${admin ? 'Сайн байна уу! Би лабораторийн бүртгэлээс дээж хайж, статистик дүгнэж, ажлын зөвлөмж өгч чадна.' : `Сайн байна уу, ${esc(ME.name)}! Таны дээжийн төлөв, шинжилгээний хариу болон дараагийн алхмын талаар асуугаарай.`}</div></div>
      ${ME.chatbot ? '' : '<div class="note" style="margin:0 14px">Чатбот одоогоор тохируулагдаагүй байна (n8n).</div>'}
      <div class="chips cb-chips">${chips.map((c) => `<button type="button" class="chip">${esc(c)}</button>`).join('')}</div>
      <form class="cb-form"><textarea rows="1" placeholder="Асуултаа бичнэ үү…" ${ME.chatbot ? '' : 'disabled'}></textarea><button class="btn" ${ME.chatbot ? '' : 'disabled'} aria-label="Илгээх">${icon('back').replace('M19 12H5M11 6l-6 6 6 6', 'M5 12h14M13 6l6 6-6 6')}</button></form>
    </section>`;
  document.body.appendChild(box);
  const panel = $('.cb-panel', box), msgs = $('.cb-msgs', box), ta = $('textarea', box), btn = $('.cb-form .btn', box);
  const toggle = (open) => {
    panel.classList.toggle('hidden', !open);
    $('.cb-fab', box).classList.toggle('hidden', open);
    if (open) setTimeout(() => ta.focus(), 50);
  };
  $('.cb-fab', box).onclick = () => toggle(true);
  $('.cb-head .close', box).onclick = () => toggle(false);
  const add = (cls, html) => {
    const d = document.createElement('div');
    d.className = `msg ${cls}`;
    d.innerHTML = html;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  };
  let busy = false;
  async function send(text) {
    text = text.trim();
    if (!text || busy || !ME.chatbot) return;
    busy = true;
    btn.disabled = true;
    $('.cb-chips', box).classList.add('hidden');
    add('user', esc(text));
    const out = add('assistant', '<span class="dots"><i></i><i></i><i></i></span>');
    try {
      const r = await api('/api/chatbot', { method: 'POST', json: { message: text } });
      out.innerHTML = md(r.reply);
    } catch (e) {
      out.innerHTML = `⚠️ ${esc(e.message)}`;
    }
    msgs.scrollTop = msgs.scrollHeight;
    busy = false;
    btn.disabled = false;
    ta.focus();
  }
  $$('.cb-chips .chip', box).forEach((c) => (c.onclick = () => send(c.textContent)));
  $('.cb-form', box).onsubmit = (e) => {
    e.preventDefault();
    const t = ta.value;
    ta.value = '';
    send(t);
  };
  ta.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('.cb-form', box).requestSubmit();
    }
  };
}

// ================= Эхлэл =================
api('/api/me')
  .then((m) => ((ME = m), start()))
  .catch(() => showLogin());
