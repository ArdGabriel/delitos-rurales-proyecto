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
  emitirSesion(res, Number(row.id));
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
