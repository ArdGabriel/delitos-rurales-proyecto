import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { getDb } from './db/connection.ts';
import { catalogosRouter } from './routes/catalogos.ts';
import { procedimientosRouter } from './routes/procedimientos.ts';
import { estadisticasRouter } from './routes/estadisticas.ts';
import { authRouter, usuariosRouter, ajustesRouter } from './routes/auth.ts';
import { getSetting, requireAuth } from './middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Inicializa SQLite, catálogos, vista estadística y usuarios iniciales
getDb();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '30mb' }));
app.use(cookieParser());

// Pública: verificación rápida del lanzador de escritorio y login / logout / sesión
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'DGDRyA', version: '1.0.2' });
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
  path.resolve(__dirname, 'dist'),
  path.resolve(ROOT_DIR, 'dist'),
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

const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`[DGDRyA Server] API operativa ejecutándose en http://127.0.0.1:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const iface of nets[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`[DGDRyA Server] Acceso desde móvil / red local (${name}): http://${iface.address}:${PORT}`);
      }
    }
  }
});
