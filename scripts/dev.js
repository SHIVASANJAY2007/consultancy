const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function readEnvMap(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const map = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    map[key] = val;
  }
  return map;
}

const frontendEnv = readEnvMap(path.join(root, 'frontend', '.env'));
const backendEnv = readEnvMap(path.join(root, 'backend', '.env'));

const forceBackend = process.env.ENABLE_BACKEND === 'true' || frontendEnv.VITE_ENABLE_BACKEND === 'true';
const hasRealDbUrl =
  Boolean(backendEnv.DATABASE_URL) &&
  !backendEnv.DATABASE_URL.includes('[YOUR-DB-PASSWORD]');
const shouldStartLocalBackend =
  forceBackend ||
  (frontendEnv.VITE_BACKEND_MODE !== 'supabase' && hasRealDbUrl);

const procs = [];
let shuttingDown = false;

function runNpm(args, useInherit = true) {
  if (process.platform === 'win32') {
    return spawn('cmd.exe', ['/c', 'npm.cmd', ...args], {
      cwd: root,
      stdio: useInherit ? 'inherit' : 'pipe',
    });
  }
  return spawn('npm', args, {
    cwd: root,
    stdio: useInherit ? 'inherit' : 'pipe',
  });
}

function ensureInstalled(dirName) {
  const pkgPath = path.join(root, dirName, 'package.json');
  const nmPath = path.join(root, dirName, 'node_modules');
  if (fs.existsSync(pkgPath) && !fs.existsSync(nmPath)) {
    console.log(`[GROZIFY] Installing ${dirName} dependencies...`);
    if (process.platform === 'win32') {
      execFileSync('cmd.exe', ['/c', 'npm.cmd', '--prefix', dirName, 'install'], {
        cwd: root,
        stdio: 'inherit',
      });
    } else {
      execFileSync(npmCmd, ['--prefix', dirName, 'install'], {
        cwd: root,
        stdio: 'inherit',
      });
    }
  }
}

function startService(name, dirName) {
  const child = runNpm(['--prefix', dirName, 'run', 'dev'], true);
  child.on('exit', (code) => {
    if (!shuttingDown && code && code !== 0) {
      console.error(`[GROZIFY] ${name} exited with code ${code}`);
    }
  });
  procs.push(child);
}

function startVoiceAiIfAvailable() {
  const voiceDir = path.join(root, 'voice-ai');
  const venvPy = process.platform === 'win32'
    ? path.join(voiceDir, '.venv', 'Scripts', 'python.exe')
    : path.join(voiceDir, '.venv', 'bin', 'python');
  if (!fs.existsSync(venvPy)) return;
  console.log('[GROZIFY] Starting SMS Voice AI Service (http://127.0.0.1:8001)...');
  const child = spawn(venvPy, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8001'], {
    cwd: voiceDir,
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    if (!shuttingDown && code && code !== 0) {
      console.error(`[GROZIFY] Voice AI exited with code ${code}`);
    }
  });
  procs.push(child);
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const p of procs) {
    if (!p.pid) continue;
    try {
      p.kill('SIGTERM');
      if (process.platform === 'win32') {
        const killer = spawn('taskkill', ['/pid', String(p.pid), '/t', '/f'], { stdio: 'ignore' });
        killer.on('error', () => {});
      }
    } catch {
      // ignore already exited processes
    }
  }
  setTimeout(() => process.exit(0), 250);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

ensureInstalled('frontend');

if (shouldStartLocalBackend) {
  ensureInstalled('backend');
  console.log('[GROZIFY] Starting Local Express Backend (http://localhost:5000) + Frontend (http://localhost:5173)...');
  startService('Backend', 'backend');
} else {
  console.log('[GROZIFY] Live Supabase Cloud Backend is active (frontend/.env -> VITE_BACKEND_MODE=supabase).');
  console.log('[GROZIFY] Starting GROZIFY ERP (http://localhost:5173) & Storefront (http://localhost:5173/shop)...');
}

startVoiceAiIfAvailable();
startService('Frontend', 'frontend');
