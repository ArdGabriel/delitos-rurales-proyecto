import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const compiledEntry = path.join(ROOT, 'dist-server', 'index.mjs');
const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');

function latestServerSourceMtime(dir) {
  if (!fs.existsSync(dir)) return 0;
  let max = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      max = Math.max(max, latestServerSourceMtime(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.sql')) {
      max = Math.max(max, fs.statSync(full).mtimeMs);
    }
  }
  return max;
}

const hasCompiled = fs.existsSync(compiledEntry);
const hasTsx = fs.existsSync(tsxCli);
const isProd = process.env.NODE_ENV === 'production';

let useCompiled = false;
if (hasCompiled) {
  if (isProd || !hasTsx) {
    useCompiled = true;
  } else {
    const compiledMtime = fs.statSync(compiledEntry).mtimeMs;
    const srcMtime = latestServerSourceMtime(path.join(ROOT, 'server'));
    useCompiled = compiledMtime >= srcMtime;
  }
}

if (useCompiled) {
  await import(pathToFileURL(compiledEntry).href);
} else if (hasTsx) {
  const child = spawn(process.execPath, [tsxCli, path.join(ROOT, 'server', 'index.ts')], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  const forward = (sig) => {
    if (!child.killed) child.kill(sig);
  };
  process.on('SIGINT', () => forward('SIGINT'));
  process.on('SIGTERM', () => forward('SIGTERM'));
  child.on('exit', (code) => process.exit(code ?? 0));
} else {
  console.error('[DGDRyA] No se encontró dist-server/index.mjs. Ejecutá "npm run build" antes de "npm start".');
  process.exit(1);
}
