import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedDemoDataIfEmpty } from './seed.ts';
import { seedUsuariosIfEmpty } from './seedUsuarios.ts';
import { ejecutarMigraciones } from './migrations.ts';
import { seedCatalogosHecho } from './seedCatalogosHecho.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveRootDir(): string {
  const candidates = [
    process.cwd(),
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '../..'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
  }
  return process.cwd();
}

const ROOT_DIR = resolveRootDir();

let dbInstance: DatabaseSync | null = null;

export function getDataDir(): string {
  const raw = (process.env.DATA_DIR || process.env.DGDRYA_DATA_DIR || './data').trim();
  const dir = path.isAbsolute(raw) ? raw : path.resolve(ROOT_DIR, raw);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getPdfDir(): string {
  const pdfDir = path.join(getDataDir(), 'pdfs');
  if (!fs.existsSync(pdfDir)) {
    fs.mkdirSync(pdfDir, { recursive: true });
  }
  return pdfDir;
}

export function getDbPath(): string {
  // Si DATA_DIR (nube / volumen persistente) o DGDRYA_DATA_DIR (instalador) están definidos, mandan siempre
  if (
    (process.env.DATA_DIR && process.env.DATA_DIR.trim()) ||
    (process.env.DGDRYA_DATA_DIR && process.env.DGDRYA_DATA_DIR.trim())
  ) {
    return path.join(getDataDir(), 'dgdrya.sqlite');
  }
  if (process.env.DATABASE_PATH && process.env.DATABASE_PATH.trim()) {
    const envPath = process.env.DATABASE_PATH.trim();
    const resolved = path.isAbsolute(envPath) ? envPath : path.resolve(ROOT_DIR, envPath);
    const parent = path.dirname(resolved);
    if (!fs.existsSync(parent)) {
      fs.mkdirSync(parent, { recursive: true });
    }
    return resolved;
  }
  return path.join(getDataDir(), 'dgdrya.sqlite');
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  // Asegura que DATA_DIR y DATA_DIR/pdfs existan al arrancar en local o en la nube
  getDataDir();
  getPdfDir();

  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const schemaCandidates = [
    path.resolve(__dirname, 'schema.sqlite.sql'),
    path.resolve(__dirname, 'db', 'schema.sqlite.sql'),
    path.resolve(ROOT_DIR, 'server', 'db', 'schema.sqlite.sql'),
    path.resolve(ROOT_DIR, 'dist-server', 'schema.sqlite.sql'),
    path.resolve(process.cwd(), 'server', 'db', 'schema.sqlite.sql'),
    path.resolve(process.cwd(), 'schema.sqlite.sql'),
  ];
  const schemaPath = schemaCandidates.find((p) => fs.existsSync(p)) || schemaCandidates[0];
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schemaSql);
  ejecutarMigraciones(db);
  seedCatalogosHecho(db);

  seedDemoDataIfEmpty(db);
  seedUsuariosIfEmpty(db);

  dbInstance = db;
  return db;
}

export function normalizeFechaHora(raw: string): string {
  const trimmed = (raw || '').trim();
  // Convierte "YYYY-MM-DDTHH:mm" -> "YYYY-MM-DD HH:mm:00"
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed.replace('T', ' ') + ':00';
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 19).replace('T', ' ');
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(trimmed)) {
    return trimmed + ':00';
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed + ' 08:00:00';
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(parsed.getSeconds())}`;
  }
  throw new Error(`Formato de fecha y hora inválido: "${raw}"`);
}
