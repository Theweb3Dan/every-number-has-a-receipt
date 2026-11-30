// Telegraph escrow-rail client, implemented from the official doc:
// https://anjoman.ai/docs/using/escrow-inference ("Putting It Together").
// Flow: POST /engine/v1/ask (no payment) -> 402 challenge -> pick scheme "escrow"
// -> fill extra.message template -> EIP-191 personal_sign -> resend with X-PAYMENT
// -> answer + receipt in X-PAYMENT-RESPONSE. x402 rail is never used.
import { randomUUID } from 'node:crypto';
import { ENGINE, MAX_BUDGET_UUSDC } from './config.js';

let spentTodayUusdc = 0; // in-process daily cap accounting (per server run)

export function getSpentToday() { return spentTodayUusdc; }

function b64encode(str) { return Buffer.from(str, 'utf8').toString('base64'); }
function b64decode(str) { return Buffer.from(str, 'base64').toString('utf8'); }

/**
 * One paid ask over the escrow rail.
 * @param {{intent?:string, params?:object, query?:string, maxBudgetUusdc?:number}} req
 * @param {import('viem').WalletClient} walletClient  wallet client bound to the burner account
 * @param {import('viem/accounts').PrivateKeyAccount} account
 * @returns {Promise<{answer:any, receipt:object|null, payments:Array, latencyMs:number, status:number}>}
 */
export async function escrowAsk(req, walletClient, account, opts = {}) {
  const maxBudget = Math.min(req.maxBudgetUusdc || MAX_BUDGET_UUSDC, MAX_BUDGET_UUSDC);
  if (spentTodayUusdc + maxBudget > (opts.dailyCapUusdc || Number(process.env.DAILY_CAP_UUSDC || 2000000))) {
    throw new Error(`daily spend cap would be exceeded (spent ${spentTodayUusdc} uUSDC today)`);
  }
  const payload = {};
  if (req.intent) { payload.intent = req.intent; payload.params = req.params || {}; }
  else if (req.query) { payload.query = req.query; }
  else throw new Error('ask requires {intent, params} or {query}');
  payload.max_budget_usdc = maxBudget;
  const body = JSON.stringify(payload);
  const jsonHeaders = { 'Content-Type': 'application/json' };
  const started = Date.now();
  // Up to 3 attempts: fresh nonce every attempt (doc rule), retrying transport
  // errors and the node's "could not be recorded; retry with a new nonce" refusal.
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { return await attemptAsk(body, jsonHeaders, walletClient, account, started); }
    catch (e) {
      lastErr = e;
      const retryable = e.code === 'TRANSPORT' || /could not be recorded/i.test(e.message || '');
      if (!retryable || attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw lastErr;
}

async function attemptAsk(body, jsonHeaders, walletClient, account, started) {
  let chRes;
  try {
    chRes = await fetch(`${ENGINE}/v1/ask`, { method: 'POST', headers: jsonHeaders, body });
  } catch (e) { const err = new Error(`challenge fetch failed: ${e.cause?.code || e.message}`); err.code = 'TRANSPORT'; throw err; }

  // 1: read the challenge (fetch done above, with transport retry at the caller)
  const challenge = await chRes.json().catch(() => null);
  if (chRes.status !== 402 || !challenge?.accepts) {
    // Some nodes may answer directly; treat anything else as an error surface.
    throw new Error(`expected 402 challenge, got HTTP ${chRes.status}: ${JSON.stringify(challenge)?.slice(0, 300)}`);
  }
  const escrow = challenge.accepts.find((a) => a.scheme === 'escrow');
  if (!escrow) throw new Error('this node does not accept escrow');

  // 2: fill the template in place and sign it verbatim
  const template = escrow.extra.message;
  const now = Math.floor(Date.now() / 1000);
  const authorization = {
    from: account.address.toLowerCase(), // lowercase, or the signature will not match
    to: escrow.payTo,
    value: template.match(/Amount:\s*(\d+)\s*uUSDC/)[1],
    validAfter: String(now - 5),
    validBefore: String(now + 100), // window must stay under 2 minutes
    nonce: randomUUID(), // fresh every attempt
  };
  const message = template
    .replace('{from}', authorization.from)
    .replace('{nonce}', authorization.nonce)
    .replace('{validAfter}', authorization.validAfter)
    .replace('{validBefore}', authorization.validBefore);
  const signature = await walletClient.signMessage({ account, message });

  // 3: same request body, now carrying the authorization
  const payment = b64encode(JSON.stringify({
    x402Version: 2,
    scheme: 'escrow',
    network: escrow.network,
    payload: { signature, authorization },
  }));
  let res;
  try {
    res = await fetch(`${ENGINE}/v1/ask`, {
      method: 'POST',
      headers: { ...jsonHeaders, 'X-PAYMENT': payment },
      body,
    });
  } catch (e) { const err = new Error(`paid fetch failed: ${e.cause?.code || e.message}`); err.code = 'TRANSPORT'; throw err; }
  const latencyMs = Date.now() - started;
  if (res.status === 402) {
    const refusal = await res.json().catch(() => ({}));
    const err = new Error(`escrow payment refused: ${refusal.reason || JSON.stringify(refusal).slice(0, 300)}`);
    err.code = 'PAYMENT_REFUSED';
    err.refusal = refusal;
    throw err;
  }
  const answer = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(`ask failed HTTP ${res.status}: ${JSON.stringify(answer)?.slice(0, 300)}`);
    err.code = 'ASK_FAILED';
    throw err;
  }
  const header = res.headers.get('x-payment-response');
  const receipt = header ? JSON.parse(b64decode(header)) : null;
  const payments = answer?.fulfillment?.payments || (receipt ? [receipt] : []);
  const billed = payments.reduce((s, p) => s + Number(p.amount_uusdc ?? p.amount ?? 0), 0);
  spentTodayUusdc += billed;
  return { answer, receipt, payments, latencyMs, status: res.status, billedUusdc: billed };
}

/** Free intent schema lookup (no payment). */
export async function intentSchema(intent) {
  const r = await fetch(`${ENGINE}/v1/intents/${intent}`);
  if (!r.ok) throw new Error(`intent lookup ${intent}: HTTP ${r.status}`);
  return r.json();
}

/** Free escrow ledger view for an address. */
export async function ledgerAccount(address) {
  const { NODE } = await import('./config.js');
  const r = await fetch(`${NODE}/v1/ledger/account/${address}`);
  if (!r.ok) throw new Error(`ledger lookup: HTTP ${r.status}`);
  return r.json();
}
