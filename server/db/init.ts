import 'dotenv/config';
import { getDb, getDbPath } from './connection.ts';

const db = getDb();
const stats = {
  dependencias: (db.prepare('SELECT COUNT(*) as c FROM cat_dependencias').get() as { c: number }).c,
  unidades: (db.prepare('SELECT COUNT(*) as c FROM cat_unidades_medida').get() as { c: number }).c,
  categorias: (db.prepare('SELECT COUNT(*) as c FROM cat_categorias_secuestro').get() as { c: number }).c,
  tipificaciones: (db.prepare('SELECT COUNT(*) as c FROM cat_tipificaciones_mapa').get() as { c: number }).c,
  procedimientos: (db.prepare('SELECT COUNT(*) as c FROM procedimientos').get() as { c: number }).c,
};

console.log(`Base de datos DGDRyA inicializada en: ${getDbPath()}`);
console.log('Resumen inicial:', stats);
