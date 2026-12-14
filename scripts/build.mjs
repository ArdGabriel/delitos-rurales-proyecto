import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

console.log('[Build DGDRyA] 1/2 Compilando frontend con Vite -> dist/ ...');
const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
execFileSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, stdio: 'inherit' });

console.log('[Build DGDRyA] 2/2 Compilando backend con esbuild -> dist-server/ ...');
const outDir = path.join(ROOT, 'dist-server');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const esbuildCli = path.join(ROOT, 'node_modules', 'esbuild', 'bin', 'esbuild');
execFileSync(
  process.execPath,
  [
    esbuildCli,
    path.join(ROOT, 'server', 'index.ts'),
    '--bundle',
    '--platform=node',
    '--target=node22',
    '--format=esm',
    '--packages=external',
    `--outfile=${path.join(outDir, 'index.mjs')}`,
  ],
  { cwd: ROOT, stdio: 'inherit' }
);

fs.copyFileSync(
  path.join(ROOT, 'server', 'db', 'schema.sqlite.sql'),
  path.join(outDir, 'schema.sqlite.sql')
);

console.log('[Build DGDRyA] Frontend (dist/) y backend (dist-server/) listos para npm start.');
