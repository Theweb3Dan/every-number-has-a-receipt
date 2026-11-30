// Brief generation flow: parallel paid asks -> figures -> claims -> fact-check pass -> brief.
// Falls back to a clearly-labelled DEMO mode (sample figures, NO purchases, NO receipts)
// when live asks are unavailable (e.g. escrow unfunded) so the UI can still be verified.
import { NODE } from './config.js';
import { escrowAsk } from './escrow.js';
import { buildClaims, composeBrief, flagFor, fmtUsd } from './brief.js';

let minerNames = null;
async function minerName(id) {
  try {
    if (!minerNames) {
      const r = await fetch(`${NODE}/api/miners`);
      const list = await r.json();
      minerNames = new Map((Array.isArray(list) ? list : list.miners || []).map((m) => [String(m.id), m.name]));
    }
    return minerNames.get(String(id)) || null;
  } catch { return null; }
}

/** Recursively find a field value in an answer object of unknown nesting. */
export function extractField(obj, names) {
  if (obj == null || typeof obj !== 'object') return undefined;
  for (const n of names) if (obj[n] !== undefined && obj[n] !== null && obj[n] !== '') return obj[n];
  for (const v of Object.values(obj)) {
    const found = extractField(v, names);
    if (found !== undefined) return found;
  }
  return undefined;
}

async function figureFromAsk(spec, wallet, account) {
  const t0 = Date.now();
  try {
    const { answer, receipt, payments, billedUusdc } = await escrowAsk(
      { intent: spec.intent, params: spec.params }, wallet, account);
    const fields = {};
    for (const [key, aliases] of Object.entries(spec.fields || {})) {
      const v = extractField(answer, aliases);
      if (v !== undefined) fields[key] = v;
    }
    const usable = spec.usable ? spec.usable(fields, answer) : Object.keys(fields).length > 0;
    if (!usable) {
      return { ...baseFig(spec), ok: false, error: 'answer had no usable fields', latencyMs: Date.now() - t0, raw: answer };
    }
    const firstReceipt = payments[0] || receipt;
    return {
      ...baseFig(spec), ok: true, fields,
      valueText: spec.format(fields, answer),
      numeric: spec.numeric ? spec.numeric(fields) : undefined,
      miner: firstReceipt?.miner != null ? String(firstReceipt.miner) : null,
      minerName: firstReceipt?.miner != null ? await minerName(firstReceipt.miner) : null,
      costUusdc: billedUusdc,
      receiptHash: firstReceipt?.receipt_hash || null,
      epochId: firstReceipt?.epoch_id ?? null,
      latencyMs: Date.now() - t0,
      payments,
    };
  } catch (e) {
    return { ...baseFig(spec), ok: false, error: String(e.message || e).slice(0, 300), latencyMs: Date.now() - t0 };
  }
}

function baseFig(spec) {
  return { key: spec.key, label: spec.label, intent: spec.intent, ref: spec.ref };
}

export const SPECS = {
  price: (symbol, i) => ({
    key: `price-${symbol}`, label: symbol, ref: `receipt ${i + 1}`, intent: 'CRYPTO_PRICE_USD',
    params: { symbol },
    fields: { price: ['price_usd', 'price'] },
    format: (f) => fmtUsd(Number(f.price)),
    numeric: (f) => Number(f.price),
    usable: (f) => isFinite(Number(f.price)) && Number(f.price) > 0,
  }),
  financial: () => ({
    key: 'fin-btc', label: 'Bitcoin market context', ref: 'receipt F', intent: 'FINANCIAL_DATA_GENERAL',
    params: { asset: 'Bitcoin' },
    fields: { marketCap: ['market_cap_usd'], volume: ['volume_24h_usd'], metrics: ['metrics'] },
    format: (f) => `market cap ${fmtUsd(Number(f.marketCap))}${f.volume ? `, 24h volume ${fmtUsd(Number(f.volume))}` : ''}`,
    usable: (f) => isFinite(Number(f.marketCap)) && Number(f.marketCap) > 0,
  }),
  yield: () => ({
    key: 'yield-usdc', label: 'USDC yield on Aave v3 (Ethereum)', ref: 'receipt Y', intent: 'CRYPTO_YIELD_RATE_GENERAL',
    params: { project: 'aave-v3', symbol: 'USDC', chain: 'Ethereum' },
    fields: { apyBps: ['supply_apy'] },
    format: (f) => `supply APY ${(Number(f.apyBps) / 100).toFixed(2)}%`,
    usable: (f) => isFinite(Number(f.apyBps)),
  }),
  macro: () => ({
    key: 'macro-us', label: 'US unemployment rate (World Bank)', ref: 'receipt M', intent: 'MACRO_ECONOMIC_INDICATOR_GENERAL',
    params: { indicator: 'unemployment rate', country: 'US' },
    fields: { rate: ['rate_pct'] },
    format: (f) => `${Number(f.rate).toFixed(1)}%`,
    usable: (f) => isFinite(Number(f.rate)),
  }),
  filing: () => ({
    key: 'filing-coinbase', label: 'Coinbase regulatory filings, last 12 months', ref: 'receipt R', intent: 'REGULATORY_FILING_MONITOR_GENERAL',
    params: { entity: 'Coinbase', period: 'last 12 months' },
    fields: { count: ['filing_count'], filings: ['filings'] },
    format: (f) => `${f.count} filings found${Array.isArray(f.filings) && f.filings[0] ? ` (latest: ${String(f.filings[0]).slice(0, 80)})` : ''}`,
    usable: (f) => isFinite(Number(f.count)),
  }),
  search: (top) => ({
    key: 'search-news', label: `What happened overnight (${top})`, ref: 'receipt S', intent: 'WEB_SEARCH_GENERAL',
    // Query phrasing measured live 26 Nov: a recency-anchored, headline-seeking
    // query returns dated news with sources; "…news today" returned generic
    // boilerplate. (Deeper search is slower — ~40 s vs ~8 s — quality wins.)
    params: { query: `${top} crypto market news in the last 24 hours: price moves, ETF flows, and the top headlines` },
    fields: { brief: ['brief'], answer: ['answer'], sources: ['sources'] },
    format: (f) => String(f.brief || f.answer || '').slice(0, 220),
    usable: (f) => Boolean(f.brief || f.answer),
  }),
};

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
  }));
  return out;
}

export async function generateLiveBrief(symbols, wallet, account) {
  const specs = symbols.map((s, i) => SPECS.price(s, i));
  const priceFigs = await mapLimit(specs, 3, (spec) => figureFromAsk(spec, wallet, account));
  const okPrices = priceFigs.filter((f) => f.ok);
  // Supporting context is only bought when at least one price landed — a brief
  // that doesn't exist gets no supporting figures (keeps the failure case at $0.00).
  const supportSpecs = okPrices.length
    ? [SPECS.financial(), SPECS.yield(), SPECS.macro(), SPECS.filing(), SPECS.search([...okPrices].sort((a, b) => b.numeric - a.numeric)[0].label)]
    : [];
  const supportFigs = await mapLimit(supportSpecs, 3, (spec) => figureFromAsk(spec, wallet, account));
  const figures = [...priceFigs, ...supportFigs];

  // Self-fact-check pass: claims are flagged, never edited.
  const claimTexts = buildClaims(priceFigs);
  const claims = await mapLimit(claimTexts, 3, async (text) => {
    try {
      const { answer, receipt, billedUusdc } = await escrowAsk(
        { intent: 'FACT_CHECK_GENERAL', params: { claim: text } }, wallet, account);
      const verdict = extractField(answer, ['verdict']);
      const reasoning = extractField(answer, ['reasoning']);
      const { flagged, reason } = flagFor(typeof verdict === 'string' ? verdict : null);
      return { text, verdict: verdict ?? null, reasoning: reasoning ?? null, flagged, flagReason: reason, costUusdc: billedUusdc, receiptHash: receipt?.receipt_hash || null };
    } catch (e) {
      const { flagged, reason } = flagFor(null);
      return { text, verdict: null, reasoning: null, flagged, flagReason: `${reason} (ask failed: ${String(e.message || e).slice(0, 120)})`, costUusdc: 0, receiptHash: null };
    }
  });

  const dateStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return composeBrief({ figures, claims, mode: 'live', dateStr });
}

const SAMPLE_PRICES = { BTC: 97142.10, ETH: 3418.55, SOL: 214.37, XRP: 2.41, DOGE: 0.3214, ADA: 0.9821 };
export function generateDemoBrief(symbols) {
  const figures = symbols.map((s, i) => ({
    key: `price-${s}`, label: s, ref: `receipt ${i + 1}`, intent: 'CRYPTO_PRICE_USD', ok: SAMPLE_PRICES[s] != null,
    valueText: SAMPLE_PRICES[s] != null ? fmtUsd(SAMPLE_PRICES[s]) + ' (SAMPLE)' : undefined,
    numeric: SAMPLE_PRICES[s], miner: null, minerName: null, costUusdc: 0, receiptHash: null, epochId: null,
    error: SAMPLE_PRICES[s] == null ? 'no sample for this symbol in demo mode' : undefined,
  }));
  const claims = buildClaims(figures).map((text) => ({
    text, verdict: null, reasoning: null, flagged: true,
    flagReason: 'DEMO MODE — fact-check not run, no purchase made', costUusdc: 0, receiptHash: null,
  }));
  const dateStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const brief = composeBrief({ figures, claims, mode: 'demo', dateStr });
  brief.demoNote = 'DEMO MODE: sample figures only. No Telegraph purchase was made and there are NO receipts. Run the funding steps and restart in live mode for a real receipted brief.';
  return brief;
}
