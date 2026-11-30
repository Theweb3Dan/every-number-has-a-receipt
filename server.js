// Zero-dependency HTTP server: UI + /api/health + /api/brief.
// Live mode when PRIVATE_KEY is set AND escrow is funded; otherwise demo mode
// (clearly labelled, sample figures, no purchases, no receipts — never faked).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NODE } from './src/config.js';
import { ledgerAccount } from './src/escrow.js';
import { generateDemoBrief, generateLiveBrief } from './src/generate.js';
import { clients, getAccount, loadEnv } from './src/wallet.js';

loadEnv();
const root = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8931);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

let account = null, wallet = null;
try { account = getAccount(); ({ wallet } = clients(account)); } catch { /* demo mode */ }

async function liveReady() {
  if (!account) return { live: false, reason: 'no PRIVATE_KEY configured' };
  try {
    const l = await ledgerAccount(account.address);
    const avail = Number(l.available ?? l.balance ?? 0);
    return avail > 0 ? { live: true, available: avail } : { live: false, reason: `escrow balance is 0 (available=${l.available}) — run: npm run fund`, ledger: l };
  } catch (e) { return { live: false, reason: `ledger check failed: ${e.message}` }; }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, { 'Content-Type': type });
    res.end(typeof body === 'string' ? body : JSON.stringify(body, null, 2));
  };
  try {
    if (url.pathname === '/api/health') {
      const ready = await liveReady();
      return send(200, {
        ok: true, app: 'Every Number Has a Receipt', network: 'Ethereum Sepolia TESTNET',
        node: NODE, wallet: account?.address || null, ...ready,
      });
    }
    if (url.pathname === '/api/brief') {
      const raw = (url.searchParams.get('symbols') || 'BTC,ETH,SOL,XRP,DOGE').toUpperCase();
      const symbols = raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5);
      const ready = await liveReady();
      if (ready.live) {
        const brief = await generateLiveBrief(symbols, wallet, account);
        return send(200, brief);
      }
      const brief = generateDemoBrief(symbols);
      brief.demoReason = ready.reason;
      return send(200, brief);
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = join(root, 'public', path);
    if (!file.startsWith(join(root, 'public'))) return send(403, 'forbidden', 'text/plain');
    return send(200, readFileSync(file, 'utf8'), MIME[extname(file)] || 'text/plain');
  } catch (e) {
    return send(500, { error: String(e.message || e) });
  }
});
server.listen(PORT, () => console.log(`Every Number Has a Receipt → http://localhost:${PORT} (testnet)`));
