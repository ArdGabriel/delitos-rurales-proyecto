import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getDb } from './db/connection.ts';
import { catalogosRouter } from './routes/catalogos.ts';
import { procedimientosRouter } from './routes/procedimientos.ts';
import { estadisticasRouter } from './routes/estadisticas.ts';
import { authRouter, usuariosRouter, ajustesRouter } from './routes/auth.ts';
import { getSetting, requireAdmin, requireAuth } from './middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Inicializa SQLite, catálogos, vista estadística y usuarios iniciales
getDb();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Pública: login / logout / sesión
app.use('/api/auth', authRouter);

// Protegidas: requieren sesión
app.get('/api/config', requireAuth, (_req, res) => {
  const key = (getSetting('google_maps_api_key') || process.env.GOOGLE_MAPS_API_KEY || '').trim();
  res.json({
    googleMapsApiKey: key,
    institucion: 'Dirección General de Delitos Rurales y Ambientales (DGDRyA)',
    provincia: 'Tucumán',
  });
});

app.use(
  '/api/catalogos',
  requireAuth,
  (req, res, next) => (req.method === 'GET' ? next() : requireAdmin(req, res, next)),
  catalogosRouter
);
app.use('/api/procedimientos', requireAuth, procedimientosRouter);
app.use('/api/estadisticas', requireAuth, estadisticasRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/ajustes', ajustesRouter);

// Servir frontend compilado en producción si existe dist/
const distPath = path.resolve(ROOT_DIR, 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[DGDRyA Server] API operativa ejecutándose en http://127.0.0.1:${PORT}`);
});
