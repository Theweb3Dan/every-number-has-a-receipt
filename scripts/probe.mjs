// Probe the supporting Intents: free schema check for each, plus one signed escrow
// attempt each (only meaningful when escrow is funded; otherwise records the refusal).
import { escrowAsk, intentSchema } from '../src/escrow.js';
import { SPECS } from '../src/generate.js';
import { clients, getAccount } from '../src/wallet.js';

const account = getAccount();
const { wallet } = clients(account);
const specs = [
  { name: 'CRYPTO_PRICE_USD {symbol:BTC}', intent: 'CRYPTO_PRICE_USD', params: { symbol: 'BTC' } },
  { name: 'FINANCIAL_DATA_GENERAL {asset:Bitcoin}', intent: 'FINANCIAL_DATA_GENERAL', params: { asset: 'Bitcoin' } },
  { name: 'CRYPTO_YIELD_RATE_GENERAL {aave-v3,USDC,Ethereum}', intent: 'CRYPTO_YIELD_RATE_GENERAL', params: { project: 'aave-v3', symbol: 'USDC', chain: 'Ethereum' } },
  { name: 'MACRO_ECONOMIC_INDICATOR_GENERAL {unemployment rate,US}', intent: 'MACRO_ECONOMIC_INDICATOR_GENERAL', params: { indicator: 'unemployment rate', country: 'US' } },
  { name: 'REGULATORY_FILING_MONITOR_GENERAL {Coinbase,last 12 months}', intent: 'REGULATORY_FILING_MONITOR_GENERAL', params: { entity: 'Coinbase', period: 'last 12 months' } },
  { name: 'WEB_SEARCH_GENERAL {BTC news}', intent: 'WEB_SEARCH_GENERAL', params: { query: 'Bitcoin crypto market news today' } },
  { name: 'FACT_CHECK_GENERAL {claim}', intent: 'FACT_CHECK_GENERAL', params: { claim: 'Bitcoin is the highest-priced asset in the basket BTC, ETH, SOL.' } },
];
for (const s of specs) {
  let schemaInfo = 'schema fetch failed';
  try {
    const sch = await intentSchema(s.intent);
    schemaInfo = `state=${sch.lifecycle?.state} miners=${sch.miner_count} class=${sch.class}`;
  } catch (e) { schemaInfo = String(e.message); }
  let askInfo;
  try {
    const r = await escrowAsk({ intent: s.intent, params: s.params }, wallet, account);
    askInfo = `PAID OK billed=${r.billedUusdc} receipt=${r.receipt?.receipt_hash} latency=${r.latencyMs}ms answer=${JSON.stringify(r.answer).slice(0, 400)}`;
  } catch (e) { askInfo = `ASK FAIL: ${String(e.message).slice(0, 240)}`; }
  console.log(`\n### ${s.name}\n- ${schemaInfo}\n- ${askInfo}`);
}
void SPECS;
