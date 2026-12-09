const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const enableBackend = process.env.ENABLE_BACKEND === 'true';

const procs = [];

if (enableBackend) {
  procs.push(
    spawn(npmCmd, ['--prefix', 'server', 'run', 'dev'], {
      cwd: root,
      stdio: 'inherit',
      shell: true,
    })
  );
} else {
  console.log('[SmartMart] Backend & DB are currently disconnected (standalone frontend mode).');
  console.log('[SmartMart] Starting React frontend only on http://localhost:5173 ...');
}

procs.push(
  spawn(npmCmd, ['--prefix', 'client', 'run', 'dev'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  })
);

function shutdown() {
  procs.forEach((p) => p.kill());
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
