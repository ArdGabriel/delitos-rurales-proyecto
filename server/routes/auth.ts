import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db/connection.ts';
import {
  COOKIE_NAME,
  cargarUsuarioSesion,
  emitirSesion,
  getSetting,
  requireAdmin,
  requireAuth,
  setSetting,
} from '../middleware/auth.ts';

export const authRouter = Router();
export const usuariosRouter = Router();
export const ajustesRouter = Router();

// Freno simple a fuerza bruta: 8 intentos fallidos por usuario+IP cada 10 minutos
const intentos = new Map<string, { n: number; desde: number }>();
const VENTANA_MS = 10 * 60 * 1000;

authRouter.post('/login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const clave = `${username}|${req.ip}`;
  const reg = intentos.get(clave);
  if (reg && Date.now() - reg.desde < VENTANA_MS && reg.n >= 8) {
    res.status(429).json({ error: 'Demasiados intentos. Espere unos minutos e intente de nuevo.' });
    return;
  }

  const row = getDb()
    .prepare('SELECT id, password_hash, activo FROM usuarios WHERE lower(username) = ?')
    .get(username) as { id: number; password_hash: string; activo: number } | undefined;

  const ok = row && bcrypt.compareSync(password, row.password_hash);
  if (!row || !ok) {
    const vigente = reg && Date.now() - reg.desde < VENTANA_MS;
    intentos.set(clave, { n: vigente ? reg!.n + 1 : 1, desde: vigente ? reg!.desde : Date.now() });
    res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    return;
  }
  if (!row.activo) {
    res.status(403).json({ error: 'Su cuenta está desactivada. Contacte al administrador.' });
    return;
  }

  intentos.delete(clave);
  emitirSesion(res, Number(row.id), req);
  res.json({ user: cargarUsuarioSesion(Number(row.id)) });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post('/cambiar-password', requireAuth, (req, res) => {
  const actual = String(req.body?.actual || '');
  const nueva = String(req.body?.nueva || '');
  if (nueva.length < 8) {
    res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
    return;
  }
  const row = getDb().prepare('SELECT password_hash FROM usuarios WHERE id = ?').get(req.user!.id) as {
    password_hash: string;
  };
  if (!bcrypt.compareSync(actual, row.password_hash)) {
    res.status(400).json({ error: 'La contraseña actual es incorrecta.' });
    return;
  }
  getDb()
    .prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')
    .run(bcrypt.hashSync(nueva, 10), req.user!.id);
  res.json({ ok: true });
});

// Solicitud pública de recuperación de contraseña dirigida al Administrador
const intentosRecuperacion = new Map<string, { n: number; desde: number }>();

authRouter.post('/recuperar-clave', (req, res) => {
  const usernameRaw = String(req.body?.username || '').trim();
  const nota = String(req.body?.nota_contacto || '').trim().slice(0, 240);
  if (usernameRaw.length < 3) {
    res.status(400).json({ error: 'Ingresá tu usuario o correo institucional.' });
    return;
  }

  const ipKey = String(req.ip || 'local');
  const reg = intentosRecuperacion.get(ipKey);
  if (reg && Date.now() - reg.desde < VENTANA_MS && reg.n >= 10) {
    res.status(429).json({ error: 'Demasiadas solicitudes seguidas. Esperá unos minutos.' });
    return;
  }
  const vigente = reg && Date.now() - reg.desde < VENTANA_MS;
  intentosRecuperacion.set(ipKey, { n: vigente ? reg!.n + 1 : 1, desde: vigente ? reg!.desde : Date.now() });

  const db = getDb();
  const userRow = db
    .prepare('SELECT id, username FROM usuarios WHERE lower(username) = ? OR lower(nombre_completo) = ? LIMIT 1')
    .get(usernameRaw.toLowerCase(), usernameRaw.toLowerCase()) as { id: number; username: string } | undefined;

  const targetUsername = userRow ? userRow.username : usernameRaw.toLowerCase();

  const existente = db
    .prepare(
      "SELECT id FROM solicitudes_recuperacion_clave WHERE lower(username_ingresado) = ? AND estado = 'PENDIENTE' ORDER BY id DESC LIMIT 1"
    )
    .get(targetUsername.toLowerCase()) as { id: number } | undefined;

  let solicitudId: number;
  if (existente) {
    solicitudId = Number(existente.id);
    db.prepare(
      "UPDATE solicitudes_recuperacion_clave SET nota_contacto = ?, usuario_id = COALESCE(usuario_id, ?), creado_en = datetime('now', 'localtime') WHERE id = ?"
    ).run(nota, userRow ? Number(userRow.id) : null, solicitudId);
  } else {
    const r = db
      .prepare(
        `INSERT INTO solicitudes_recuperacion_clave (username_ingresado, usuario_id, nota_contacto, estado)
         VALUES (?, ?, ?, 'PENDIENTE')`
      )
      .run(targetUsername, userRow ? Number(userRow.id) : null, nota);
    solicitudId = Number(r.lastInsertRowid);
  }

  res.status(201).json({
    ok: true,
    solicitudId,
    codigo: `REC-${String(solicitudId).padStart(4, '0')}`,
  });
});

authRouter.get('/estado-recuperacion', (req, res) => {
  const usernameRaw = String(req.query?.username || '').trim().toLowerCase();
  if (!usernameRaw) {
    res.status(400).json({ error: 'Ingresá tu usuario para consultar.' });
    return;
  }

  const db = getDb();
  const userRow = db
    .prepare('SELECT username FROM usuarios WHERE lower(username) = ? OR lower(nombre_completo) = ? LIMIT 1')
    .get(usernameRaw, usernameRaw) as { username: string } | undefined;

  const buscado = userRow ? userRow.username.toLowerCase() : usernameRaw;
  const row = db
    .prepare(
      `SELECT id, estado, creado_en, resuelto_en
       FROM solicitudes_recuperacion_clave
       WHERE lower(username_ingresado) = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(buscado) as { id: number; estado: string; creado_en: string; resuelto_en: string | null } | undefined;

  if (!row) {
    res.json({ encontrada: false });
    return;
  }

  res.json({
    encontrada: true,
    codigo: `REC-${String(row.id).padStart(4, '0')}`,
    estado: row.estado,
    creado_en: row.creado_en,
    resuelto_en: row.resuelto_en,
  });
});

// ----------------------------- Administración de usuarios (solo ADMIN)
usuariosRouter.use(requireAuth, requireAdmin);

function mapUsuario(u: any) {
  return {
    id: Number(u.id),
    username: u.username,
    nombre_completo: u.nombre_completo,
    jerarquia_cargo: u.jerarquia_cargo,
    dependencia_id: u.dependencia_id !== null ? Number(u.dependencia_id) : null,
    dependencia_nombre: u.dependencia_nombre ?? null,
    rol: u.rol,
    activo: Boolean(u.activo),
    creado_en: u.creado_en,
  };
}

const SELECT_USUARIO = `
  SELECT u.id, u.username, u.nombre_completo, u.jerarquia_cargo, u.dependencia_id,
         d.nombre AS dependencia_nombre, u.rol, u.activo, u.creado_en
  FROM usuarios u LEFT JOIN cat_dependencias d ON d.id = u.dependencia_id`;

function contarAdminsActivos(): number {
  return Number(
    (getDb().prepare("SELECT COUNT(*) AS c FROM usuarios WHERE rol = 'ADMIN' AND activo = 1").get() as any).c
  );
}

usuariosRouter.get('/', (_req, res) => {
  const rows = getDb().prepare(`${SELECT_USUARIO} ORDER BY u.activo DESC, u.username ASC`).all();
  res.json(rows.map(mapUsuario));
});

usuariosRouter.get('/solicitudes-clave', (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT s.id, s.username_ingresado, s.usuario_id, s.nota_contacto, s.estado,
              s.resuelta_por, s.creado_en, s.resuelto_en,
              u.username AS usuario_username, u.nombre_completo, u.jerarquia_cargo,
              u.activo AS usuario_activo, d.nombre AS dependencia_nombre
       FROM solicitudes_recuperacion_clave s
       LEFT JOIN usuarios u ON u.id = COALESCE(
         s.usuario_id,
         (SELECT u2.id FROM usuarios u2 WHERE lower(u2.username) = lower(s.username_ingresado) LIMIT 1)
       )
       LEFT JOIN cat_dependencias d ON d.id = u.dependencia_id
       ORDER BY CASE WHEN s.estado = 'PENDIENTE' THEN 0 ELSE 1 END, s.id DESC
       LIMIT 40`
    )
    .all() as any[];

  res.json(
    rows.map((r) => ({
      id: Number(r.id),
      codigo: `REC-${String(r.id).padStart(4, '0')}`,
      username_ingresado: r.username_ingresado,
      usuario_id: r.usuario_id !== null && r.usuario_id !== undefined ? Number(r.usuario_id) : null,
      usuario_username: r.usuario_username ?? null,
      nombre_completo: r.nombre_completo ?? null,
      jerarquia_cargo: r.jerarquia_cargo ?? null,
      dependencia_nombre: r.dependencia_nombre ?? null,
      usuario_activo: r.usuario_activo === null || r.usuario_activo === undefined ? null : Boolean(r.usuario_activo),
      nota_contacto: r.nota_contacto || '',
      estado: r.estado as 'PENDIENTE' | 'RESUELTA' | 'DESCARTADA',
      resuelta_por: r.resuelta_por ?? null,
      creado_en: r.creado_en,
      resuelto_en: r.resuelto_en ?? null,
    }))
  );
});

usuariosRouter.post('/solicitudes-clave/:id/resolver', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const password = String(req.body?.password || '');
  if (password.length < 8) {
    res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
    return;
  }

  const sol = db.prepare('SELECT * FROM solicitudes_recuperacion_clave WHERE id = ?').get(id) as any;
  if (!sol) {
    res.status(404).json({ error: 'Solicitud no encontrada.' });
    return;
  }

  let targetUserId: number | null = sol.usuario_id ? Number(sol.usuario_id) : null;
  if (!targetUserId) {
    const matched = db
      .prepare('SELECT id FROM usuarios WHERE lower(username) = lower(?) LIMIT 1')
      .get(String(sol.username_ingresado || '')) as { id: number } | undefined;
    if (matched) targetUserId = Number(matched.id);
  }

  if (!targetUserId) {
    res.status(400).json({
      error: `No existe una cuenta registrada con "${sol.username_ingresado}". Creá el usuario primero o descartá la solicitud.`,
    });
    return;
  }

  const adminLabel = `${req.user!.nombre_completo} (@${req.user!.username})`;
  db.prepare('UPDATE usuarios SET password_hash = ?, activo = 1 WHERE id = ?').run(
    bcrypt.hashSync(password, 10),
    targetUserId
  );
  db.prepare(
    "UPDATE solicitudes_recuperacion_clave SET estado = 'RESUELTA', usuario_id = ?, resuelta_por = ?, resuelto_en = datetime('now', 'localtime') WHERE id = ?"
  ).run(targetUserId, adminLabel, id);

  res.json({ ok: true });
});

usuariosRouter.post('/solicitudes-clave/:id/descartar', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const adminLabel = `${req.user!.nombre_completo} (@${req.user!.username})`;
  const r = db
    .prepare(
      "UPDATE solicitudes_recuperacion_clave SET estado = 'DESCARTADA', resuelta_por = ?, resuelto_en = datetime('now', 'localtime') WHERE id = ?"
    )
    .run(adminLabel, id);
  if (r.changes === 0) {
    res.status(404).json({ error: 'Solicitud no encontrada.' });
    return;
  }
  res.json({ ok: true });
});

usuariosRouter.post('/', (req, res) => {
  try {
    const b = req.body || {};
    const username = String(b.username || '').trim().toLowerCase();
    const nombre = String(b.nombre_completo || '').trim();
    const password = String(b.password || '');
    const rol = b.rol === 'ADMIN' ? 'ADMIN' : 'USUARIO';
    if (!/^[a-z0-9._@+-]{3,80}$/.test(username)) {
      res.status(400).json({ error: 'El usuario debe tener 3-80 caracteres (letras, números, punto, guion, @).' });
      return;
    }
    if (!nombre) {
      res.status(400).json({ error: 'El nombre completo es obligatorio.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    const r = getDb()
      .prepare(
        `INSERT INTO usuarios (username, nombre_completo, jerarquia_cargo, dependencia_id, password_hash, rol, activo)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        username,
        nombre,
        b.jerarquia_cargo ? String(b.jerarquia_cargo).trim() : null,
        b.dependencia_id ? Number(b.dependencia_id) : null,
        bcrypt.hashSync(password, 10),
        rol
      );
    const row = getDb().prepare(`${SELECT_USUARIO} WHERE u.id = ?`).get(Number(r.lastInsertRowid));
    res.status(201).json(mapUsuario(row));
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Ya existe un usuario con ese nombre de usuario.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo crear el usuario.' });
  }
});

usuariosRouter.patch('/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const actual = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id) as any;
  if (!actual) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  const b = req.body || {};
  const rol = b.rol !== undefined ? (b.rol === 'ADMIN' ? 'ADMIN' : 'USUARIO') : actual.rol;
  const activo = b.activo !== undefined ? (b.activo ? 1 : 0) : actual.activo;

  const pierdeAdmin = actual.rol === 'ADMIN' && actual.activo && (rol !== 'ADMIN' || !activo);
  if (pierdeAdmin && contarAdminsActivos() <= 1) {
    res.status(400).json({ error: 'Debe existir al menos un administrador activo.' });
    return;
  }
  if (id === req.user!.id && !activo) {
    res.status(400).json({ error: 'No puede desactivar su propia cuenta.' });
    return;
  }

  db.prepare(
    `UPDATE usuarios SET nombre_completo = ?, jerarquia_cargo = ?, dependencia_id = ?, rol = ?, activo = ? WHERE id = ?`
  ).run(
    b.nombre_completo !== undefined ? String(b.nombre_completo).trim() || actual.nombre_completo : actual.nombre_completo,
    b.jerarquia_cargo !== undefined ? (b.jerarquia_cargo ? String(b.jerarquia_cargo).trim() : null) : actual.jerarquia_cargo,
    b.dependencia_id !== undefined ? (b.dependencia_id ? Number(b.dependencia_id) : null) : actual.dependencia_id,
    rol,
    activo,
    id
  );
  res.json(mapUsuario(db.prepare(`${SELECT_USUARIO} WHERE u.id = ?`).get(id)));
});

usuariosRouter.post('/:id/reset-password', (req, res) => {
  const password = String(req.body?.password || '');
  if (password.length < 8) {
    res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    return;
  }
  const r = getDb()
    .prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?')
    .run(bcrypt.hashSync(password, 10), Number(req.params.id));
  if (r.changes === 0) {
    res.status(404).json({ error: 'Usuario no encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// ----------------------------- Ajustes (Google Maps API key)
ajustesRouter.use(requireAuth, requireAdmin);

ajustesRouter.get('/', (_req, res) => {
  const envKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  const panelKey = getSetting('google_maps_api_key') || '';
  const k = (panelKey || envKey).trim();
  res.json({
    googleMapsConfigurada: Boolean(k),
    googleMapsKeyEnmascarada: k ? `${k.slice(0, 6)}…${k.slice(-4)}` : '',
    origen: panelKey.trim() ? 'PANEL' : envKey.trim() ? 'ENV' : 'NINGUNA',
  });
});

ajustesRouter.put('/google-maps', (req, res) => {
  const key = String(req.body?.apiKey || '').trim();
  setSetting('google_maps_api_key', key);
  res.json({ ok: true, configurada: Boolean(key) });
});
