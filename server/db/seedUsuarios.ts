import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

export function seedUsuariosIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS total FROM usuarios').get() as { total: number };
  if (Number(row.total) > 0) return;

  const dep = db
    .prepare('SELECT id FROM cat_dependencias ORDER BY id ASC LIMIT 1')
    .get() as { id: number } | undefined;
  const ins = db.prepare(
    `INSERT INTO usuarios (username, nombre_completo, jerarquia_cargo, dependencia_id, password_hash, rol, activo)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  );
  ins.run(
    'ardilesgabriel1@gmail.com',
    'Administrador del Sistema',
    'Administrador',
    dep?.id ?? null,
    bcrypt.hashSync('Genaro@1', 10),
    'ADMIN'
  );
  ins.run('operador1', 'Operador de Prueba', 'Oficial Ayudante', dep?.id ?? null, bcrypt.hashSync('Rurales2026!', 10), 'USUARIO');
  console.log('[DGDRyA] Usuarios iniciales creados: ardilesgabriel1@gmail.com y operador1');
}
