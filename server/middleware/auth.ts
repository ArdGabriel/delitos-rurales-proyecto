import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getDb } from '../db/connection.ts';

export const COOKIE_NAME = 'dgdrya_session';
const SESSION_HOURS = 10;

export interface UsuarioSesion {
  id: number;
  username: string;
  nombre_completo: string;
  jerarquia_cargo: string | null;
  dependencia_id: number | null;
  dependencia_nombre: string | null;
  rol: 'ADMIN' | 'USUARIO';
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: UsuarioSesion;
  }
}

export function getSetting(clave: string): string | null {
  const row = getDb().prepare('SELECT valor FROM configuracion WHERE clave = ?').get(clave) as
    | { valor: string | null }
    | undefined;
  return row?.valor ?? null;
}

export function setSetting(clave: string, valor: string): void {
  getDb()
    .prepare(
      'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor'
    )
    .run(clave, valor);
}

const DEV_FALLBACK_JWT_SECRET = 'dgdrya-local-dev-fallback-secret-change-in-cloud-2026';
let jwtWarnedInProd = false;

function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) return envSecret;

  if (process.env.NODE_ENV === 'production' && !jwtWarnedInProd) {
    jwtWarnedInProd = true;
    console.warn(
      '[DGDRyA Auth] Aviso: JWT_SECRET no está definido en variables de entorno; usando secreto local persistido en DATA_DIR. Defina JWT_SECRET en Railway/Render.'
    );
  }

  try {
    let s = getSetting('jwt_secret');
    if (!s) {
      s = crypto.randomBytes(48).toString('hex');
      setSetting('jwt_secret', s);
    }
    return s;
  } catch {
    return DEV_FALLBACK_JWT_SECRET;
  }
}

export function esRequestHttps(req: Request): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return Boolean(req.secure || proto === 'https');
}

export function emitirSesion(res: Response, userId: number, req?: Request): void {
  const token = jwt.sign({ uid: userId }, getJwtSecret(), { expiresIn: `${SESSION_HOURS}h` });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req ? esRequestHttps(req) : process.env.COOKIE_SECURE === 'true',
    maxAge: SESSION_HOURS * 3600 * 1000,
    path: '/',
  });
}

export function cargarUsuarioSesion(userId: number): UsuarioSesion | null {
  const row = getDb()
    .prepare(
      `SELECT u.id, u.username, u.nombre_completo, u.jerarquia_cargo, u.dependencia_id,
              d.nombre AS dependencia_nombre, u.rol
       FROM usuarios u
       LEFT JOIN cat_dependencias d ON d.id = u.dependencia_id
       WHERE u.id = ? AND u.activo = 1`
    )
    .get(userId) as any;
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    nombre_completo: row.nombre_completo,
    jerarquia_cargo: row.jerarquia_cargo,
    dependencia_id: row.dependencia_id !== null ? Number(row.dependencia_id) : null,
    dependencia_nombre: row.dependencia_nombre,
    rol: row.rol,
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: 'Sesión no iniciada.' });
    return;
  }
  try {
    const payload = jwt.verify(token, getJwtSecret()) as { uid: number };
    const user = cargarUsuarioSesion(payload.uid);
    if (!user) {
      res.status(401).json({ error: 'Usuario inexistente o desactivado.' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Sesión vencida. Inicie sesión nuevamente.' });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (req.user?.rol !== 'ADMIN') {
    res.status(403).json({ error: 'Acción reservada para administradores.' });
    return;
  }
  next();
}
