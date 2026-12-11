import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const INSTALLER_SRC = path.resolve(ROOT, 'installer');
const STAGING = path.resolve(INSTALLER_SRC, '.staging');
const PAYLOAD_DIR = path.resolve(STAGING, 'payload');
const OUTPUT_DIR = path.resolve(ROOT, 'instalador');

const CSC_CANDIDATES = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
];

function log(step) {
  console.log(`[Instalador DGDRyA] ${step}`);
}

function findCsc() {
  const found = CSC_CANDIDATES.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error('No se encontró el compilador nativo de Windows (.NET Framework csc.exe).');
  }
  return found;
}

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

async function main() {
  const t0 = Date.now();
  const cscPath = findCsc();
  const icoPath = path.join(INSTALLER_SRC, 'dgdrya.ico');
  if (!fs.existsSync(icoPath)) {
    throw new Error(`No existe el ícono institucional en ${icoPath}`);
  }

  log('1/7 Compilando interfaz web de producción (Vite)...');
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  execFileSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, stdio: 'inherit' });

  log('2/7 Preparando directorio temporal de empaquetado...');
  cleanDir(STAGING);
  fs.mkdirSync(path.join(PAYLOAD_DIR, 'app'), { recursive: true });
  fs.mkdirSync(path.join(PAYLOAD_DIR, 'runtime'), { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  log('3/7 Empaquetando servidor API + SQLite en un único módulo autónomo (esbuild)...');
  const esbuildCli = path.join(ROOT, 'node_modules', 'esbuild', 'bin', 'esbuild');
  const serverOut = path.join(PAYLOAD_DIR, 'app', 'server.cjs');
  execFileSync(
    process.execPath,
    [
      esbuildCli,
      path.join(ROOT, 'server', 'index.ts'),
      '--bundle',
      '--platform=node',
      '--target=node22',
      '--format=cjs',
      '--external:node:sqlite',
      '--define:import.meta.url=__importMetaUrl',
      '--banner:js=const __importMetaUrl = require("node:url").pathToFileURL(__filename).href;',
      `--outfile=${serverOut}`,
    ],
    { cwd: ROOT, stdio: 'inherit' }
  );

  fs.copyFileSync(
    path.join(ROOT, 'server', 'db', 'schema.sqlite.sql'),
    path.join(PAYLOAD_DIR, 'app', 'schema.sqlite.sql')
  );
  copyDirRecursive(path.join(ROOT, 'dist'), path.join(PAYLOAD_DIR, 'app', 'dist'));
  fs.copyFileSync(icoPath, path.join(PAYLOAD_DIR, 'dgdrya-hd.ico'));

  // Instantánea limpia y compacta (VACUUM INTO) de la base actual como semilla opcional
  const currentDbPath = path.join(ROOT, 'data', 'dgdrya.sqlite');
  if (fs.existsSync(currentDbPath)) {
    log('4/7 Generando instantánea consistente de la base de datos inicial (130 Comisarías y catálogos)...');
    const seedDir = path.join(PAYLOAD_DIR, 'seed');
    fs.mkdirSync(seedDir, { recursive: true });
    const seedOut = path.join(seedDir, 'dgdrya.sqlite');
    const srcDb = new DatabaseSync(currentDbPath);
    const escapedOut = seedOut.replace(/'/g, "''");
    srcDb.exec(`VACUUM INTO '${escapedOut}';`);
    srcDb.close();
  }

  log('5/7 Compilando ejecutables livianos de escritorio y desinstalador...');

  // Compilar DGDRyA.exe (Lanzador liviano + Bandeja del sistema)
  execFileSync(
    cscPath,
    [
      '/nologo',
      '/target:winexe',
      '/optimize+',
      `/win32icon:${icoPath}`,
      `/out:${path.join(PAYLOAD_DIR, 'DGDRyA.exe')}`,
      path.join(INSTALLER_SRC, 'Launcher.cs'),
    ],
    { cwd: ROOT, stdio: 'inherit' }
  );

  // Compilar Desinstalar_DGDRyA.exe
  execFileSync(
    cscPath,
    [
      '/nologo',
      '/target:winexe',
      '/optimize+',
      `/win32icon:${icoPath}`,
      `/out:${path.join(PAYLOAD_DIR, 'Desinstalar_DGDRyA.exe')}`,
      path.join(INSTALLER_SRC, 'Uninstaller.cs'),
    ],
    { cwd: ROOT, stdio: 'inherit' }
  );

  log('6/7 Comprimiendo paquete autónomo payload.zip (compresión óptima)...');
  const payloadZip = path.join(STAGING, 'payload.zip');
  const psCompress = [
    'Add-Type -AssemblyName System.IO.Compression;',
    'Add-Type -AssemblyName System.IO.Compression.FileSystem;',
    `$src = '${PAYLOAD_DIR.replace(/'/g, "''")}';`,
    `$zipPath = '${payloadZip.replace(/'/g, "''")}';`,
    'if (Test-Path $zipPath) { Remove-Item -Force $zipPath };',
    '$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create);',
    'try {',
    '  Get-ChildItem -Path $src -Recurse -File | ForEach-Object {',
    '    $rel = $_.FullName.Substring($src.Length + 1).Replace("\\", "/");',
    '    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null;',
    '  }',
    '} finally { $zip.Dispose() }',
  ].join(' ');
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCompress], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  log('7/7 Compilando instalador final Instalar_Sistema_DGDRyA_Setup.exe...');
  const setupExePath = path.join(OUTPUT_DIR, 'Instalar_Sistema_DGDRyA_Setup.exe');
  execFileSync(
    cscPath,
    [
      '/nologo',
      '/target:winexe',
      '/optimize+',
      '/r:System.IO.Compression.dll',
      '/r:System.IO.Compression.FileSystem.dll',
      `/win32icon:${icoPath}`,
      `/resource:${payloadZip},payload.zip`,
      `/out:${setupExePath}`,
      path.join(INSTALLER_SRC, 'Setup.cs'),
    ],
    { cwd: ROOT, stdio: 'inherit' }
  );

  const readmeContent = [
    '=========================================================================',
    '  SISTEMA OPERATIVO, MAPA DELICTUAL Y ESTADÍSTICA — DGDRyA TUCUMÁN',
    '  Guía rápida del Instalador para Windows (v1.0.0)',
    '=========================================================================',
    '',
    '1. INSTALACIÓN (EN ESTA PC O CUALQUIER OTRA PC CON WINDOWS 10 / 11):',
    '   - Ejecute "Instalar_Sistema_DGDRyA_Setup.exe" con doble clic.',
    '   - El instalador es 100% autónomo: NO necesita instalar Node.js ni',
    '     dependencias adicionales en la computadora destino.',
    '   - Al finalizar creará el acceso directo "Sistema Operativo DGDRyA"',
    '     con el escudo oficial en el Escritorio y en el Menú Inicio.',
    '',
    '2. USO DIARIO:',
    '   - Abra el programa desde el ícono del Escritorio "Sistema Operativo DGDRyA".',
    '   - Se abrirá en su propia ventana de escritorio sin consolas negras y',
    '     quedará activo el escudo de la DGDRyA en la bandeja del sistema',
    '     (junto al reloj de Windows), desde donde puede hacer copias de',
    '     seguridad (.sqlite) en un clic o cerrar completamente el motor.',
    '',
    '3. CREDENCIALES POR DEFECTO:',
    '   - Administrador: ardilesgabriel1@gmail.com  |  Clave: Genaro@1',
    '   - Operador:      operador1                  |  Clave: Rurales2026!',
    '',
    '4. UBICACIÓN DE DATOS Y RESPALDOS:',
    '   - Base de datos SQLite y PDFs adjuntos:',
    '     %LOCALAPPDATA%\\DGDRyA\\data\\dgdrya.sqlite',
    '   - Al actualizar o reinstalar el programa, sus hechos y procedimientos',
    '     cargados se conservan automáticamente.',
    '',
  ].join('\r\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'LEEME_INSTALACION.txt'), readmeContent, 'utf-8');

  fs.rmSync(STAGING, { recursive: true, force: true });

  const sizeMb = (fs.statSync(setupExePath).size / (1024 * 1024)).toFixed(2);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  log(`¡Listo en ${secs}s! Instalador generado en: ${setupExePath} (${sizeMb} MB)`);
}

main().catch((err) => {
  console.error('[Instalador DGDRyA] Error:', err);
  process.exit(1);
});
