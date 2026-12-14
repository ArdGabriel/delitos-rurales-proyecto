import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { getDataDir, getDb, getDbPath } from './db/connection.ts';
import { catalogosRouter } from './routes/catalogos.ts';
import { procedimientosRouter } from './routes/procedimientos.ts';
import { estadisticasRouter } from './routes/estadisticas.ts';
import { authRouter, usuariosRouter, ajustesRouter } from './routes/auth.ts';
import { getSetting, requireAuth } from './middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = fs.existsSync(path.join(process.cwd(), 'package.json'))
  ? process.cwd()
  : path.resolve(__dirname, '..');

// Inicializa DATA_DIR, SQLite, catálogos, migraciones y usuarios iniciales
getDb();

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';

// Confiar en cabeceras X-Forwarded-* cuando corre detrás de proxy inverso (Railway / Render)
app.set('trust proxy', 1);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '30mb' }));
app.use(cookieParser());

// Pública: chequeo de salud 200 OK para Railway / Render y lanzador local
app.get('/api/health', (_req, res) => {
  try {
    getDb().prepare('SELECT 1 AS ok').get();
    res.status(200).json({
      status: 'ok',
      ok: true,
      app: 'DGDRyA',
      version: '1.0.3',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(503).json({
      status: 'error',
      ok: false,
      error: err?.message || 'Base de datos no disponible',
    });
  }
});

app.use('/api/auth', authRouter);

// Protegidas: requieren sesión
app.get('/api/config', requireAuth, (_req, res) => {
  const key = (
    getSetting('google_maps_api_key') ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
  res.json({
    googleMapsApiKey: key,
    institucion: 'Dirección General de Delitos Rurales y Ambientales (DGDRyA)',
    provincia: 'Tucumán',
  });
});

app.use('/api/catalogos', requireAuth, catalogosRouter);
app.use('/api/procedimientos', requireAuth, procedimientosRouter);
app.use('/api/estadisticas', requireAuth, estadisticasRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/ajustes', ajustesRouter);

// Servir frontend compilado en producción con caché nativa de alta velocidad
const distCandidates = [
  process.env.DGDRYA_DIST_DIR ? path.resolve(process.env.DGDRYA_DIST_DIR) : '',
  path.resolve(ROOT_DIR, 'dist'),
  path.resolve(__dirname, '../dist'),
  path.resolve(__dirname, 'dist'),
].filter(Boolean);
const distPath = distCandidates.find((p) => fs.existsSync(p)) || path.resolve(ROOT_DIR, 'dist');

if (fs.existsSync(distPath)) {
  app.use(
    '/assets',
    express.static(path.join(distPath, 'assets'), {
      maxAge: '7d',
      immutable: true,
    })
  );
  app.use(
    express.static(distPath, {
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, HOST, () => {
  console.log(`[DGDRyA Server] Escuchando en http://${HOST}:${PORT} (local: http://127.0.0.1:${PORT})`);
  console.log(`[DGDRyA Server] DATA_DIR: ${getDataDir()} | SQLite: ${getDbPath()}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const iface of nets[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`[DGDRyA Server] Acceso desde móvil / red local (${name}): http://${iface.address}:${PORT}`);
      }
    }
  }
});
