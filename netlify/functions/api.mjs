// Netlify Function twin of server.js (which stays the local/long-running server).
// /api/health — the real live check against the Telegraph escrow ledger.
// /api/brief — a live brief takes ~2 minutes of paid Telegraph asks, far longer
// than a serverless function may run, so this returns the latest brief actually
// generated live by this app (real figures, real receipts), labelled as such
// via servedNote. Nothing here fakes a receipt.
import { NODE } from '../../src/config.js';
import { ledgerAccount } from '../../src/escrow.js';
import { clients, getAccount } from '../../src/wallet.js';
import latestBrief from '../../data/latest-brief.json' with { type: 'json' };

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

export default async (req) => {
  const url = new URL(req.url);
  try {
    if (url.pathname === '/api/health') {
      const ready = await liveReady();
      return Response.json({
        ok: true, app: 'Every Number Has a Receipt', network: 'Ethereum Sepolia TESTNET',
        node: NODE, wallet: account?.address || null, ...ready,
      });
    }
    if (url.pathname === '/api/brief') {
      const brief = structuredClone(latestBrief);
      brief.servedNote = 'This is the latest brief this app generated live through Telegraph (29 Nov 2026, BTC/ETH/SOL/XRP/DOGE) — every figure was really bought and every receipt below is verifiable. A fresh live brief takes ~2 minutes of paid asks, so it is generated on the project server rather than inside this serverless page; the health check above is live.';
      return Response.json(brief);
    }
    return new Response('not found', { status: 404 });
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
};

export const config = { path: ['/api/health', '/api/brief'] };
