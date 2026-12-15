import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { hashSecret } from './secrets.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, '..', 'data'));
const DB_PATH = path.join(DATA_DIR, 'lab.db');
const COUNT_TABLES = ['admins', 'clients', 'samples', 'results', 'messages'];
const SQLITE_SIDEcars = new Set(['lab.db', 'lab.db-wal', 'lab.db-shm', 'lab.db-journal']);

function assertFile(filePath, description) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`${description} does not exist: ${filePath}`);
    throw error;
  }
  if (!stat.isFile()) throw new Error(`${description} is not a regular file: ${filePath}`);
}

function openDatabase(filePath, readOnly = false) {
  assertFile(filePath, 'SQLite database');
  const db = new DatabaseSync(filePath, { readOnly });
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}

function readIntegrity(db) {
  const rows = db.prepare('PRAGMA integrity_check').all();
  const values = rows.map((row) => Object.values(row)[0]);
  if (values.length !== 1 || values[0] !== 'ok') throw new Error('SQLite integrity check failed.');
  return 'ok';
}

function tableNames(db) {
  return new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
}

function pathContains(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`));
}

function assertNonOverlappingPaths(first, second) {
  if (pathContains(first, second) || pathContains(second, first)) {
    throw new Error('Source and destination directories must not overlap.');
  }
}

function pathExists(filePath) {
  try {
    fs.lstatSync(filePath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function assertNewDirectory(destination) {
  if (pathExists(destination)) throw new Error(`Destination already exists; refusing to overwrite: ${destination}`);
  const parent = path.dirname(destination);
  if (!fs.statSync(parent).isDirectory()) throw new Error(`Destination parent is not a directory: ${parent}`);
}

function copyTree(source, destination, skipSqliteFiles = false, isRoot = true) {
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (isRoot && skipSqliteFiles && SQLITE_SIDEcars.has(entry.name)) continue;
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(to, { mode: 0o700 });
      copyTree(from, to, skipSqliteFiles, false);
    } else if (entry.isFile()) {
      fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      fs.chmodSync(to, 0o600);
    } else {
      throw new Error(`Unsupported file type in data directory: ${from}`);
    }
  }
}

function verifyStandaloneDatabase(filePath) {
  const db = openDatabase(filePath, true);
  try {
    return readIntegrity(db);
  } finally {
    db.close();
  }
}

function getTableCount(db, tables, name) {
  return tables.has(name) ? db.prepare(`SELECT COUNT(*) AS count FROM "${name}"`).get().count : null;
}

function showStatus() {
  const db = openDatabase(DB_PATH, true);
  try {
    const tables = tableNames(db);
    const status = {
      databasePath: DB_PATH,
      integrity: readIntegrity(db),
      tables: Object.fromEntries(COUNT_TABLES.map((name) => [name, { exists: tables.has(name), count: getTableCount(db, tables, name) }])),
    };
    console.log(JSON.stringify(status, null, 2));
  } finally {
    db.close();
  }
}

function readHidden(prompt) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Password reset requires an interactive terminal; passwords are not accepted as arguments or environment values.');
  }
  process.stdout.write(prompt);
  input.setEncoding('utf8');
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error) => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u0003' || char === '\u0004') return finish(new Error('Password reset cancelled.'));
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else if (char >= ' ' && char !== '\u007f') value += char;
        if (value.length > 1024) return finish(new Error('Password is too long.'));
      }
    };
    input.on('data', onData);
  });
}

async function resetAdminPassword(usernameArg) {
  const username = usernameArg || process.env.ADMIN_USER || 'admin';
  const db = openDatabase(DB_PATH);
  try {
    const tables = tableNames(db);
    if (!tables.has('admins')) throw new Error('Database has no admins table.');
    const admin = db.prepare('SELECT id FROM admins WHERE lower(username) = lower(?)').get(username);
    if (!admin) throw new Error('No matching administrator record exists; no account was created.');

    const password = await readHidden('New admin password (hidden): ');
    const confirmation = await readHidden('Repeat new admin password (hidden): ');
    const first = Buffer.from(password, 'utf8');
    const second = Buffer.from(confirmation, 'utf8');
    if (first.length < 8) throw new Error('Password must be at least 8 characters long.');
    if (first.length !== second.length || !crypto.timingSafeEqual(first, second)) {
      throw new Error('Passwords do not match.');
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db.prepare('UPDATE admins SET pass_hash = ? WHERE id = ?').run(hashSecret(password), admin.id);
      if (result.changes !== 1) throw new Error('Expected exactly one administrator row to be updated.');
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    console.log('Password hash updated for one existing administrator. No account was created or deleted.');
  } finally {
    db.close();
  }
}

function backup(destinationArg) {
  if (!destinationArg) throw new Error('Usage: npm run db:backup -- <new-backup-directory>');
  const destination = path.resolve(destinationArg);
  assertNewDirectory(destination);
  assertNonOverlappingPaths(DATA_DIR, destination);
  const parent = path.dirname(destination);
  const temporary = fs.mkdtempSync(path.join(parent, '.lab-db-backup-'));
  fs.chmodSync(temporary, 0o700);
  const snapshot = path.join(temporary, 'lab.db');
  try {
    copyTree(DATA_DIR, temporary, true);
    const db = openDatabase(DB_PATH);
    try {
      const escaped = snapshot.replace(/'/g, "''");
      db.exec(`VACUUM INTO '${escaped}'`);
    } finally {
      db.close();
    }
    fs.chmodSync(snapshot, 0o600);
    verifyStandaloneDatabase(snapshot);
    fs.renameSync(temporary, destination);
    console.log(`Verified backup created: ${destination}`);
  } catch (error) {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { recursive: true, force: true });
    throw error;
  }
}

function restore(backupArg, destinationArg) {
  if (!backupArg || !destinationArg) {
    throw new Error('Usage: npm run db:restore -- <backup-directory> <new-data-directory>');
  }
  const backupDir = path.resolve(backupArg);
  const destination = path.resolve(destinationArg);
  if (!fs.statSync(backupDir).isDirectory()) throw new Error(`Backup source is not a directory: ${backupDir}`);
  assertFile(path.join(backupDir, 'lab.db'), 'Backup database');
  assertNewDirectory(destination);
  assertNonOverlappingPaths(backupDir, destination);
  verifyStandaloneDatabase(path.join(backupDir, 'lab.db'));

  const parent = path.dirname(destination);
  const temporary = fs.mkdtempSync(path.join(parent, '.lab-db-restore-'));
  fs.chmodSync(temporary, 0o700);
  try {
    copyTree(backupDir, temporary);
    verifyStandaloneDatabase(path.join(temporary, 'lab.db'));
    fs.renameSync(temporary, destination);
    console.log(`Verified restore created at: ${destination}`);
    console.log('Set DATA_DIR to this directory and keep it mounted on persistent storage before starting the application.');
  } catch (error) {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { recursive: true, force: true });
    throw error;
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'status') return showStatus();
  if (command === 'reset-admin-password') return resetAdminPassword(args[0]);
  if (command === 'backup') return backup(args[0]);
  if (command === 'restore') return restore(args[0], args[1]);
  throw new Error('Commands: status | reset-admin-password [username] | backup <new-directory> | restore <backup-directory> <new-data-directory>');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
