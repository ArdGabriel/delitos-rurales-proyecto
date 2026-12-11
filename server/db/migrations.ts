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
      "VARCHAR(12) CHECK (franja_horaria IS NULL OR franja_horaria IN ('MADRUGADA', 'MANANA', 'TARDE', 'NOCHE'))",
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
