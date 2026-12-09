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

export function getDataDir(): string {
  if (process.env.DGDRYA_DATA_DIR && process.env.DGDRYA_DATA_DIR.trim()) {
    return path.resolve(process.env.DGDRYA_DATA_DIR.trim());
  }
  return path.resolve(ROOT_DIR, 'data');
}

export function getDbPath(): string {
  if (process.env.DATABASE_PATH && process.env.DATABASE_PATH.trim()) {
    const envPath = process.env.DATABASE_PATH.trim();
    return path.isAbsolute(envPath) ? envPath : path.resolve(ROOT_DIR, envPath);
  }
  return path.join(getDataDir(), 'dgdrya.sqlite');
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

  const schemaCandidates = [
    path.resolve(__dirname, 'schema.sqlite.sql'),
    path.resolve(__dirname, 'db', 'schema.sqlite.sql'),
    path.resolve(process.cwd(), 'schema.sqlite.sql'),
    path.resolve(ROOT_DIR, 'server', 'db', 'schema.sqlite.sql'),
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
