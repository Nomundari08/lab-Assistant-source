// Монгол Улсын стандартын каталог (estandard.gov.mn-ийн нийтэд нээлттэй жагсаалт).
// data/standards-catalog.json-д хадгалж, 24 цаг тутам шинэчилнэ. Чатбот "search_standards" хэрэгслээр хайна.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './db.js';

const BASE = 'https://estandard.gov.mn';
const FILE = path.join(DATA_DIR, 'standards-catalog.json');
const MAX_AGE_MS = 24 * 3600_000;
let catalog = [];
let loadedAt = 0;

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

async function post(pathname) {
  const r = await fetch(`${BASE}${pathname}`, {
    method: 'POST',
    headers: { 'User-Agent': 'Mozilla/5.0 (LabAssistant standards catalog)' },
    body: '{}',
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`${pathname}: ${r.status}`);
  return r.json();
}

function build(list, types) {
  const typeName = Object.fromEntries(types.map((t) => [t.id, t.name]));
  const seen = new Set();
  return list
    .filter((s) => s.is_active && !seen.has(s.id) && seen.add(s.id)) // API нэг стандартыг ангилал бүрээр давтдаг
    .map((s) => {
      const year = s.accept_date ? new Date(s.accept_date).getFullYear() : '';
      const label = `${typeName[s.type_id] || s.standard_type_name || 'MNS'} ${s.standard_number}${year ? ':' + year : ''}`.trim();
      return {
        label,
        number: String(s.standard_number ?? ''),
        year,
        title: (s.title_mng || '').replace(/\s+/g, ' ').trim(),
        title_eng: (s.title_eng || '').replace(/\s+/g, ' ').trim(),
        pages: s.page_number || null,
        national: Boolean(s.is_national_standard),
        status_code: s.status_id,
      };
    });
}

export async function refreshCatalog() {
  const [list, types] = await Promise.all([post('/api/standard/get_standard_list_website'), post('/api/standard/get_refer_standard_type')]);
  const items = build(list, types);
  if (items.length < 100) throw new Error('Каталог хэт цөөн мөртэй ирлээ');
  fs.writeFileSync(FILE, JSON.stringify({ fetchedAt: new Date().toISOString(), items }));
  catalog = items;
  loadedAt = Date.now();
  return items.length;
}

function loadFromDisk() {
  if (!fs.existsSync(FILE)) return false;
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  catalog = j.items || [];
  loadedAt = Date.parse(j.fetchedAt) || 0;
  return catalog.length > 0;
}

/** Эхлүүлэхэд дуудна: дискнээс ачаалж, хуучирсан бол ар талд шинэчилнэ. */
export function initStandards() {
  try {
    loadFromDisk();
  } catch (e) {
    console.error('Стандартын каталог уншиж чадсангүй:', e.message);
  }
  const refresh = () =>
    refreshCatalog()
      .then((n) => console.log(`Стандартын каталог шинэчлэгдлээ: ${n} стандарт`))
      .catch((e) => console.error('Стандартын каталог шинэчилж чадсангүй:', e.message));
  if (Date.now() - loadedAt > MAX_AGE_MS) refresh();
  setInterval(refresh, MAX_AGE_MS).unref();
}

/**
 * Хайлт: дугаар (жишээ "0900", "MNS 6308", "ISO 6579") эсвэл нэрийн үгс (бүгд тохирох).
 * Энгийн оноо: дугаар яг тохирвол өндөр, нэрэнд үг бүр орсон бол, үндэсний стандарт бага зэрэг давуу.
 */
export function searchStandards(q, limit = 10) {
  const query = norm(q);
  if (!query) return [];
  const numMatch = query.match(/(\d{2,5}(?:[-.]\d+)*)/);
  const words = query
    .replace(/\b(mns|iso|cac|astm|iec|en|gost|гост|стандарт|стандартын|стандартууд)\b/g, ' ')
    .split(/[\s,.;:()/-]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w))
    .map((w) => (w.length > 5 ? w.slice(0, w.length - 2) : w)); // монгол нөхцөлийг сулруулах
  const scored = [];
  for (const s of catalog) {
    const hay = norm(`${s.label} ${s.title} ${s.title_eng}`);
    let score = 0;
    if (numMatch && (s.number === numMatch[1] || s.number.replace(/^0+/, '') === numMatch[1].replace(/^0+/, ''))) score += 10;
    else if (numMatch && s.label.toLowerCase().includes(numMatch[1])) score += 4;
    if (words.length) {
      const hits = words.filter((w) => hay.includes(w)).length;
      if (hits === words.length) score += 5 + hits;
      else if (hits >= Math.ceil(words.length * 0.6)) score += hits;
    }
    if (score > 0) scored.push({ s, score: score + (s.national ? 0.5 : 0) + (s.status_code === 1 ? 0.3 : 0) });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(Number(limit) || 10, 25))
    .map(({ s }) => s);
}

export const catalogInfo = () => ({ count: catalog.length, fetchedAt: loadedAt ? new Date(loadedAt).toISOString() : null });
