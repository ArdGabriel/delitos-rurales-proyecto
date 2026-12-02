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
const ROOT_DIR = path.resolve(__dirname, '../..');

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  const envPath = process.env.DATABASE_PATH || './data/dgdrya.sqlite';
  return path.isAbsolute(envPath) ? envPath : path.resolve(ROOT_DIR, envPath);
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const schemaPath = path.resolve(__dirname, 'schema.sqlite.sql');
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
