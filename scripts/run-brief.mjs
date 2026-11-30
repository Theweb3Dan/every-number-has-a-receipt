// CLI brief: node scripts/run-brief.mjs [BTC,ETH,SOL,XRP,DOGE]
// Live when escrow is funded; otherwise prints the demo-mode brief (labelled).
import { ledgerAccount } from '../src/escrow.js';
import { generateDemoBrief, generateLiveBrief } from '../src/generate.js';
import { clients, getAccount } from '../src/wallet.js';

const symbols = (process.argv[2] || 'BTC,ETH,SOL,XRP,DOGE').toUpperCase().split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5);
let brief = null;
try {
  const account = getAccount();
  const { wallet } = clients(account);
  const l = await ledgerAccount(account.address);
  if (Number(l.available ?? 0) > 0) brief = await generateLiveBrief(symbols, wallet, account);
  else console.error('Escrow available balance is 0 — demo mode. Ledger:', JSON.stringify(l));
} catch (e) { console.error('Live mode unavailable:', e.message, '— demo mode.'); }
if (!brief) brief = generateDemoBrief(symbols);
console.log(JSON.stringify(brief, null, 2));
