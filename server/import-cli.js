// Хэрэглээ: npm run import -- "Дээж бүртгэл 2026 он.xlsx"
import fs from 'node:fs';
import { importWorkbook, writeCredentialsCsv } from './import.js';

const file = process.argv[2];
if (!file) {
  console.error('Excel файлын замыг өгнө үү: npm run import -- "файл.xlsx"');
  process.exit(1);
}
const summary = importWorkbook(fs.readFileSync(file));
console.log(`Нэмэгдсэн: ${summary.added}, давхардсан тул алгассан: ${summary.skipped}`);
for (const s of summary.sheets) console.log(`  ${s.sheet} (${s.kind}): ${s.added}`);
const csv = writeCredentialsCsv(summary.credentials);
if (csv) console.log(`${summary.credentials.length} шинэ харилцагчийн нэвтрэх код: ${csv}`);
