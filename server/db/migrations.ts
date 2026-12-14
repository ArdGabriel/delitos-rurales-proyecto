import { DatabaseSync } from 'node:sqlite';

function columnasDe(db: DatabaseSync, tabla: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${tabla})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function asegurarColumnas(db: DatabaseSync, tabla: string, columnas: Array<[string, string]>): void {
  const existentes = columnasDe(db, tabla);
  for (const [nombre, ddl] of columnas) {
    if (!existentes.has(nombre)) {
      db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${nombre} ${ddl}`);
    }
  }
}

export function ejecutarMigraciones(db: DatabaseSync): void {
  asegurarColumnas(db, 'procedimientos', [
    [
      'tipo_alta',
      "VARCHAR(20) CHECK (tipo_alta IS NULL OR tipo_alta IN ('HECHO_GENERAL', 'DENUNCIA', 'PROCEDIMIENTO', 'OPERATIVO'))",
    ],
    ['es_procedimiento_denuncia', 'BOOLEAN NOT NULL DEFAULT 0 CHECK (es_procedimiento_denuncia IN (0, 1))'],
    ['jurisdiccion_id', 'INT REFERENCES cat_jurisdicciones(id)'],
    ['direccion_hecho', 'VARCHAR(200)'],
    ['dia_semana', 'VARCHAR(12)'],
    [
      'franja_horaria',
      "VARCHAR(20) CHECK (franja_horaria IS NULL OR franja_horaria IN ('MADRUGADA', 'MANANA', 'VESPERTINA', 'SIESTA', 'TARDE', 'NOCHE'))",
    ],
    ['lugar_hecho_id', 'INT REFERENCES cat_lugares_hecho(id)'],
    ['detalle_lugar_id', 'INT REFERENCES cat_detalles_lugar(id)'],
    ['resuelto', 'BOOLEAN CHECK (resuelto IS NULL OR resuelto IN (0, 1))'],
    ['resuelto_por', 'TEXT'],
    ['delito_id', 'INT REFERENCES cat_delitos(id)'],
    ['modus_operandi_id', 'INT REFERENCES cat_modus_operandi(id)'],
    ['vehiculos_utilizados', 'TEXT'],
    ['desc_vehiculos_utilizados', 'TEXT'],
    ['armas_utilizadas', 'TEXT'],
    ['detalle_arma', 'TEXT'],
    ['detalle_elementos_sustraidos', 'TEXT'],
    ['detalle_elementos_secuestrados', 'TEXT'],
    ['pdf_nombre', 'VARCHAR(255)'],
    ['pdf_archivo', 'VARCHAR(255)'],
  ]);

  asegurarColumnas(db, 'allanamientos', [
    ['jurisdiccion_id', 'INT REFERENCES cat_jurisdicciones(id)'],
    ['dependencia_id', 'INT REFERENCES cat_dependencias(id)'],
    ['id_allanamiento', 'VARCHAR(60)'],
    ['fecha_allanamiento', 'VARCHAR(10)'],
    ['hora_allanamiento', 'VARCHAR(5)'],
    ['lugar_hecho_id', 'INT REFERENCES cat_lugares_hecho(id)'],
    ['detalle_lugar_id', 'INT REFERENCES cat_detalles_lugar(id)'],
  ]);

  asegurarColumnas(db, 'cat_jurisdicciones', [['unidad_regional', 'VARCHAR(40)']]);

  // Ampliar CHECK de franja_horaria en bases existentes para admitir las 6 franjas oficiales (incluyendo VESPERTINA y SIESTA)
  const ddlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'procedimientos'")
    .get() as { sql?: string } | undefined;
  if (ddlRow?.sql && ddlRow.sql.includes("'MADRUGADA'") && !ddlRow.sql.includes("'VESPERTINA'")) {
    db.exec(`
      BEGIN;
      ALTER TABLE procedimientos ADD COLUMN franja_horaria_v2 VARCHAR(20) CHECK (
        franja_horaria_v2 IS NULL OR franja_horaria_v2 IN ('MADRUGADA', 'MANANA', 'VESPERTINA', 'SIESTA', 'TARDE', 'NOCHE')
      );
      UPDATE procedimientos SET franja_horaria_v2 = franja_horaria;
      ALTER TABLE procedimientos DROP COLUMN franja_horaria;
      ALTER TABLE procedimientos RENAME COLUMN franja_horaria_v2 TO franja_horaria;
      COMMIT;
    `);
  }

  // Recalcular franja_horaria según los 6 rangos oficiales cuando exista hora en fecha_hora y limpiar 'No consta' en armas_utilizadas
  const filasMigrar = db
    .prepare('SELECT id, fecha_hora, franja_horaria, armas_utilizadas FROM procedimientos')
    .all() as Array<{
    id: number;
    fecha_hora: string | null;
    franja_horaria: string | null;
    armas_utilizadas: string | null;
  }>;

  if (filasMigrar.length > 0) {
    const updFranja = db.prepare('UPDATE procedimientos SET franja_horaria = ? WHERE id = ?');
    const updArmas = db.prepare('UPDATE procedimientos SET armas_utilizadas = ? WHERE id = ?');

    for (const row of filasMigrar) {
      const timePart = String(row.fecha_hora || '').split(/[T ]/)[1] || '';
      const hh = Number(timePart.slice(0, 2));
      if (timePart.length >= 2 && Number.isFinite(hh)) {
        let nuevaFranja: string;
        if (hh <= 4) nuevaFranja = 'MADRUGADA';
        else if (hh <= 8) nuevaFranja = 'MANANA';
        else if (hh <= 12) nuevaFranja = 'VESPERTINA';
        else if (hh <= 16) nuevaFranja = 'SIESTA';
        else if (hh <= 19) nuevaFranja = 'TARDE';
        else nuevaFranja = 'NOCHE';

        if (row.franja_horaria !== nuevaFranja) {
          updFranja.run(nuevaFranja, Number(row.id));
        }
      }

      if (row.armas_utilizadas && row.armas_utilizadas.toLowerCase().includes('no consta')) {
        try {
          const arr = JSON.parse(row.armas_utilizadas);
          if (Array.isArray(arr)) {
            const limpias = arr
              .map((x) => String(x || '').trim())
              .filter((x) => Boolean(x) && x.toLowerCase() !== 'no consta');
            const finalArr = limpias.length > 0 ? limpias : ['Ninguna'];
            updArmas.run(JSON.stringify(finalArr), Number(row.id));
          }
        } catch {
          // ignorar si no es JSON
        }
      }
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS solicitudes_recuperacion_clave (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username_ingresado TEXT NOT NULL,
      usuario_id INTEGER NULL REFERENCES usuarios(id) ON DELETE SET NULL,
      nota_contacto TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'RESUELTA', 'DESCARTADA')),
      resuelta_por TEXT NULL,
      creado_en TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      resuelto_en TEXT NULL
    );
  `);
}
