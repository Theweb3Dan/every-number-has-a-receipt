// GATE ASK: one paid CRYPTO_PRICE_USD ask end-to-end over the escrow rail.
// Writes full evidence (or the precise failure point) to ../gate-ask-result.md.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { uusdcToUsd } from '../src/config.js';
import { escrowAsk, ledgerAccount } from '../src/escrow.js';
import { clients, getAccount } from '../src/wallet.js';

const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'gate-ask-result.md');
const account = getAccount();
const { wallet } = clients(account);
const startedAt = new Date().toISOString();
let ledgerBefore = null;
try { ledgerBefore = await ledgerAccount(account.address); } catch { /* optional */ }

let md = `# Gate Ask Result — CRYPTO_PRICE_USD via escrow rail\n\n- When: ${startedAt}\n- Wallet: ${account.address} (Ethereum Sepolia testnet burner)\n- Ledger before: \`${JSON.stringify(ledgerBefore)}\`\n\n`;
try {
  const t0 = Date.now();
  const { answer, receipt, payments, latencyMs, billedUusdc } = await escrowAsk(
    { intent: 'CRYPTO_PRICE_USD', params: { symbol: 'BTC' } }, wallet, account);
  md += `## ✅ PASS\n\n- Latency: ${latencyMs} ms (total wall ${Date.now() - t0} ms)\n- Billed: ${billedUusdc} µUSDC (${uusdcToUsd(billedUusdc)})\n- Receipt: \`${JSON.stringify(receipt)}\`\n- Payments: \`${JSON.stringify(payments)}\`\n- Answer: \`${JSON.stringify(answer).slice(0, 2000)}\`\n`;
  console.log('GATE ASK PASS', receipt?.receipt_hash, billedUusdc);
} catch (e) {
  md += `## ❌ FAIL\n\n- Error: ${e.message}\n- Code: ${e.code || 'n/a'}\n`;
  if (e.refusal) md += `- Node refusal body: \`${JSON.stringify(e.refusal).slice(0, 1000)}\`\n`;
  if (/insufficient escrow/i.test(e.message)) {
    md += `\n**Interpretation (per official escrow doc):** this exact refusal is returned only AFTER the node's signature verification succeeds — "An unfunded wallet gets \`insufficient escrow for delivery\`… it means the signature verified and only the balance is missing." So the signing path is proven; the failure point is the escrow FUNDING step (wallet holds 0 Sepolia ETH for gas, so mint/approve/deposit cannot run). See build-report.md §Blockers.\n`;
  }
  console.log('GATE ASK FAIL:', e.message);
}
writeFileSync(outPath, md);
console.log('Evidence written to', outPath);
