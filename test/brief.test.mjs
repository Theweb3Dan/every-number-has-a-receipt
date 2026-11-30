import assert from 'node:assert/strict';
import test from 'node:test';
import { buildClaims, composeBrief, flagFor } from '../src/brief.js';
import { extractField, generateDemoBrief } from '../src/generate.js';

const fig = (label, numeric, ok = true) => ({
  key: `price-${label}`, label, ref: 'receipt 1', intent: 'CRYPTO_PRICE_USD', ok,
  valueText: '$' + numeric, numeric, miner: '377', minerName: 'Test Miner',
  costUusdc: 10000, receiptHash: '0xabc', epochId: 1, latencyMs: 10,
});

test('flagFor: good verdicts do not flag; bad/abstain do', () => {
  assert.equal(flagFor('True').flagged, false);
  assert.equal(flagFor('Mostly True').flagged, false);
  assert.equal(flagFor('False').flagged, true);
  assert.equal(flagFor('Unverified').flagged, true);
  assert.equal(flagFor(null).flagged, true);
});

test('buildClaims caps at 3 and uses real figures', () => {
  const claims = buildClaims([fig('BTC', 97000), fig('ETH', 3400), fig('SOL', 214)]);
  assert.equal(claims.length, 3);
  assert.match(claims[0], /BTC is the highest-priced/);
});

test('composeBrief: no usable prices -> NO VERDICT, asserts nothing', () => {
  const b = composeBrief({ figures: [fig('ZZZ', 0, false)], claims: [], mode: 'live', dateStr: 'today' });
  assert.equal(b.verdict, 'NO VERDICT');
  assert.match(b.lines.join(' '), /insufficient ranked supply/);
});

test('composeBrief: flagged claims are shown flagged, never edited', () => {
  const claims = [{ text: 'BTC is the highest-priced asset in this basket, at $97,000.', verdict: 'Unverified', flagged: true, flagReason: 'checker verdict: Unverified', costUusdc: 10000, receiptHash: '0xdef' }];
  const b = composeBrief({ figures: [fig('BTC', 97000)], claims, mode: 'live', dateStr: 'today' });
  assert.ok(b.lines.some((l) => l.includes('⚠️ UNVERIFIED') && l.includes(claims[0].text)));
  assert.match(b.costLine, /test USDC/);
});

test('demo brief: sample figures, zero receipts, zero cost', () => {
  const b = generateDemoBrief(['BTC', 'ETH', 'SOL']);
  assert.equal(b.mode, 'demo');
  assert.ok(b.figures.every((f) => !f.receiptHash));
  assert.equal(b.totalCostUusdc, 0);
  assert.ok(b.demoNote.includes('No Telegraph purchase was made'));
});

test('extractField finds nested answer fields', () => {
  const ans = { result: { fields: { price_usd: 123.4 } } };
  assert.equal(extractField(ans, ['price_usd', 'price']), 123.4);
  assert.equal(extractField(ans, ['missing']), undefined);
});
