// Pure brief composer for "Every Number Has a Receipt".
// Same inputs in -> same brief out. No network, no LLM. Unit-tested.
// A figure is: { key, label, intent, ok, valueText, fields, miner, minerName,
//                costUusdc, receiptHash, epochId, latencyMs, error }
// A claim is:  { text, verdict, reasoning, flagged, flagReason, costUusdc, receiptHash }

export function fmtUsd(n) {
  if (n == null || isNaN(n)) return 'n/a';
  if (Math.abs(n) >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
  if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1) return '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return '$' + Number(n).toFixed(6);
}

const BAD_VERDICTS = ['False', 'Mostly False', 'Misleading', 'Mixed', 'Unverified'];

/** Decide whether a fact-check result flags its claim. Abstention = flagged, never edited. */
export function flagFor(verdict) {
  if (!verdict) return { flagged: true, reason: 'checker abstained or returned no verdict' };
  if (BAD_VERDICTS.includes(verdict)) return { flagged: true, reason: `checker verdict: ${verdict}` };
  return { flagged: false, reason: `checker verdict: ${verdict}` };
}

/** Build up to 3 deterministic claim sentences from price figures (for the fact-check pass). */
export function buildClaims(priceFigures) {
  const ok = priceFigures.filter((f) => f.ok && typeof f.numeric === 'number');
  if (!ok.length) return [];
  const sorted = [...ok].sort((a, b) => b.numeric - a.numeric);
  const claims = [`${sorted[0].label} is the highest-priced asset in this basket, at ${fmtUsd(sorted[0].numeric)}.`];
  if (sorted.length >= 2) {
    const top = sorted[0], bottom = sorted[sorted.length - 1];
    if (bottom.numeric > 0) {
      const ratio = top.numeric / bottom.numeric;
      claims.push(`${top.label} trades at about ${ratio >= 100 ? Math.round(ratio).toLocaleString('en-US') : ratio.toFixed(1)} times the price of ${bottom.label}.`);
    }
    claims.push(`The basket's cheapest asset is ${bottom.label} at ${fmtUsd(bottom.numeric)}.`);
  }
  return claims.slice(0, 3);
}

export function toThread(lines, footer) {
  const posts = [];
  let current = '';
  for (const line of lines) {
    if (!line) continue;
    if ((current + ' ' + line).trim().length > 260 && current) { posts.push(current.trim()); current = line; }
    else current = (current + ' ' + line).trim();
  }
  if (current) posts.push(current.trim());
  if (footer) posts.push(footer);
  return posts.map((p, i) => `${i + 1}/${posts.length} ${p}`);
}

export function composeBrief({ figures, claims, mode, dateStr }) {
  const prices = figures.filter((f) => f.intent === 'CRYPTO_PRICE_USD');
  const okPrices = prices.filter((f) => f.ok);
  const totalCost = figures.reduce((s, f) => s + (f.costUusdc || 0), 0)
    + claims.reduce((s, c) => s + (c.costUusdc || 0), 0);
  const receiptCount = figures.filter((f) => f.receiptHash).length + claims.filter((c) => c.receiptHash).length;
  const askCount = figures.length + claims.length;

  if (!okPrices.length) {
    return {
      verdict: 'NO VERDICT',
      mode,
      title: 'No Verdict — Insufficient Ranked Supply',
      lines: [
        'NO VERDICT — insufficient ranked supply.',
        'No price provider returned a usable answer for this basket, so this brief asserts nothing.',
        'Failed asks are never billed on Telegraph: $0.00 was charged for the failed requests.',
      ],
      figures, claims,
      totalCostUusdc: totalCost, receiptCount, askCount,
      costLine: `This brief cost $${(totalCost / 1e6).toFixed(2)} in test USDC across ${askCount} attempted requests · ${receiptCount} receipts · Ethereum Sepolia testnet · reproducible.`,
      thread: [],
    };
  }

  const lines = [];
  lines.push(mode === 'demo'
    ? `DEMO market brief for ${dateStr} — SAMPLE figures only: no Telegraph purchase was made and nothing below carries a receipt. Live mode buys every figure through Telegraph (testnet).`
    : `Your receipted market brief for ${dateStr} — every figure below was bought through Telegraph (testnet) and carries its receipt.`);
  for (const f of okPrices) lines.push(`${f.label}: ${f.valueText} [${f.ref}]`);
  for (const f of figures.filter((x) => x.intent !== 'CRYPTO_PRICE_USD' && x.ok)) {
    lines.push(`${f.label}: ${f.valueText} [${f.ref}]`);
  }
  const failed = figures.filter((f) => !f.ok);
  for (const f of failed) lines.push(`${f.label}: unavailable — provider returned no usable answer (not billed if the ask failed).`);
  for (const c of claims) {
    lines.push(c.flagged ? `⚠️ UNVERIFIED — "${c.text}" (${c.flagReason})` : `Claim checked ✓ — "${c.text}"`);
  }
  lines.push('Not financial advice — just bought-and-receipted data.');

  const footer = 'Built for Telegraph Hackathon Season II, Mission 13. Every number has a receipt. #TelegraphH2';
  return {
    verdict: 'OK',
    mode,
    title: 'Every Number Has a Receipt — Market Brief',
    lines, figures, claims,
    totalCostUusdc: totalCost, receiptCount, askCount,
    costLine: mode === 'demo'
      ? 'DEMO MODE — $0.00 spent · 0 paid requests · 0 receipts. A live brief publishes its real cost here.'
      : `This brief cost $${(totalCost / 1e6).toFixed(2)} in test USDC across ${askCount} paid requests · ${receiptCount} receipts · Ethereum Sepolia testnet · reproducible.`,
    thread: toThread(lines.slice(0, 6), footer),
  };
}
