// Smoke check: boot the server, hit /api/health and /api/brief, assert shapes. No paid asks.
import { spawn } from 'node:child_process';

const PORT = 8947;
const child = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let health = null;
  for (let i = 0; i < 30 && !health; i++) {
    try { health = await (await fetch(`http://localhost:${PORT}/api/health`)).json(); }
    catch { await wait(500); }
  }
  if (!health) throw new Error('server did not come up within 15s');
  console.log('health:', JSON.stringify(health));
  if (!health.ok) throw new Error('health not ok');
  const brief = await (await fetch(`http://localhost:${PORT}/api/brief?symbols=BTC,ETH,SOL,ZZZFAKE`)).json();
  console.log('brief verdict:', brief.verdict, '| mode:', brief.mode, '| figures:', brief.figures?.length, '| costLine:', brief.costLine);
  if (!brief.costLine || !Array.isArray(brief.figures)) throw new Error('brief shape wrong');
  if (brief.mode === 'demo' && brief.figures.some((f) => f.receiptHash)) throw new Error('demo mode must never carry receipts');
  const page = await (await fetch(`http://localhost:${PORT}/`)).text();
  if (!page.includes('Every Number Has a Receipt')) throw new Error('index page wrong');
  console.log('SMOKE PASS');
} finally { child.kill(); }
