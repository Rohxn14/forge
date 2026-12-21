import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dbPath = path.resolve(root, 'forge.sandbox.db');
const apiPort = '3002';
const webPort = '5174';
const apiBase = `http://localhost:${apiPort}/api`;

const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const viteCli = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

if (!existsSync(tsxCli) || !existsSync(viteCli)) {
  console.error('Missing node_modules binaries. Run `npm install` first.');
  process.exit(1);
}

if (!existsSync(dbPath)) {
  console.log('Sandbox DB not found. Run `npm run sandbox:seed` first to populate sample data.');
}

const server = spawn(process.execPath, [tsxCli, 'server/index.ts'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: apiPort,
    FORGE_DB_PATH: dbPath,
  },
});

const web = spawn(process.execPath, [viteCli, '--port', webPort, '--strictPort'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_API_BASE: apiBase,
  },
});

console.log(`\nForge Sandbox starting:`);
console.log(`  UI:  http://localhost:${webPort}`);
console.log(`  API: ${apiBase}`);
console.log(`  DB:  ${dbPath}\n`);

function killTree(child) {
  if (!child?.pid) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

let closing = false;
const shutdown = () => {
  if (closing) return;
  closing = true;
  killTree(server);
  killTree(web);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
server.on('error', err => {
  console.error('Failed to start sandbox API:', err);
  shutdown();
  process.exit(1);
});
web.on('error', err => {
  console.error('Failed to start sandbox Vite:', err);
  shutdown();
  process.exit(1);
});
server.on('exit', code => {
  if (!closing) {
    console.error(`Sandbox API exited (${code ?? 'unknown'})`);
    shutdown();
    process.exit(code ?? 1);
  }
});
web.on('exit', code => {
  if (!closing) {
    console.error(`Sandbox Vite exited (${code ?? 'unknown'})`);
    shutdown();
    process.exit(code ?? 1);
  }
});
