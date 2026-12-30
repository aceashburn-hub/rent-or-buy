// Runs every test. Needs Python 3 and Chrome (set CHROME if it is not at /usr/bin/google-chrome).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.chdir(path.join(import.meta.dirname, '..'));
const state = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-'));
let failed = 0;
const run = async (cmd, ...args) => {
  const p = spawn(cmd, args); let out = '';
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (d) => out += d);
  const status = await new Promise((r) => p.on('close', r)), bad = out.split('\n').filter((l) => l.startsWith('FAIL')).length;
  console.log(`== ${args[0]}: ${(out.match(/^ok/gm) || []).length} passed, ${bad} failed` + (status ? ', did not finish' : ''));
  if (bad || status) { failed = 1; console.log(out); }
};
const math = [run('python3', 'test/check.py'), run('node', 'test/explain.mjs')];
const server = spawn('npx', ['wrangler', 'dev', '-c', 'test/wrangler.jsonc', '--port', '8799', '--persist-to', state], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = '';
for (const s of [server.stdout, server.stderr]) s.on('data', (d) => log += d);
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch('http://localhost:8799/rent-or-buy/')).ok) break; } catch { /* not up yet */ }
    if (i > 90) throw new Error('The server did not start\n' + log);
    await new Promise((r) => setTimeout(r, 500));
  }
  await Promise.all([...math, run('node', 'test/worker.mjs'), run('node', 'test/browser.mjs')]);
} finally { process.kill(-server.pid); }
process.exit(failed);
