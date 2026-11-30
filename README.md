# Every Number Has a Receipt

**Telegraph Hackathon Season II · Track: Apps & Agents · Mission 13 — Asset Management**

A market research brief where **no number is asserted — every figure is bought through
Telegraph** from a ranked Miner/Provider, and ships with its receipt: Miner, Intent,
cost, and `receipt_hash`, verifiable against the node's epoch record. Before
publishing, the brief **fact-checks its own claim sentences** through
`FACT_CHECK_GENERAL`; claims the checker contradicts or abstains on are **flagged in
the brief, never silently edited**.

> Network: **Ethereum Sepolia TESTNET** everywhere. Test USDC is a test token.
> Nothing in this project touches mainnet or real money.

## What it does

1. You pick a basket (default BTC, ETH, SOL, XRP, DOGE — up to 5 symbols).
2. The app fires parallel paid Telegraph asks, one per figure:
   - `CRYPTO_PRICE_USD` per asset (deterministic, 60 miners)
   - `FINANCIAL_DATA_GENERAL` (Bitcoin market cap / volume)
   - `CRYPTO_YIELD_RATE_GENERAL` (Aave v3 USDC supply APY)
   - `MACRO_ECONOMIC_INDICATOR_GENERAL` (US unemployment, World Bank)
   - `REGULATORY_FILING_MONITOR_GENERAL` (Coinbase filings, last 12 months)
   - `WEB_SEARCH_GENERAL` (what happened overnight)
3. It composes a plain-English brief + auto-drafted X thread, with a **receipt panel**
   footnoting every figure to its purchase.
4. It builds up to 3 claim sentences from the bought figures and **fact-checks each
   one** with a paid `FACT_CHECK_GENERAL` ask. Unverified claims are published
   flagged: `⚠️ UNVERIFIED — "…" (checker verdict: …)`.
5. Failure case: a nonsense basket gets **“NO VERDICT — insufficient ranked supply”**,
   asserts nothing, and shows **$0.00 billed** — failed asks are never billed.
6. Every brief closes with a cost line: total test-USDC cost, number of paid
   requests, number of receipts.

## How payment works (escrow rail)

Implemented from the official doc, no SDK:
https://anjoman.ai/docs/using/escrow-inference

`POST /engine/v1/ask` → **402 challenge** → pick the `escrow` entry in `accepts` →
fill its `extra.message` template (`{from}` lowercased, fresh nonce, ≤2-minute
validity window) → sign with EIP-191 `personal_sign` → resend with the base64
envelope in `X-PAYMENT` → answer + receipt in `X-PAYMENT-RESPONSE`
(`receipt_hash`, `miner`, `amount_uusdc`, `epoch_id`). The x402 rail is **not**
used (reported broken since 17 Nov 2026).

## Run it

Prerequisites: Node 20+, a fresh **testnet-only** wallet (never one holding real
funds).

```bash
npm install
npm run wallet          # generates the burner wallet -> app/.env (chmod 600)
# Get a little free Sepolia ETH for gas, sent to the printed address (browser, ~2 min):
#   https://www.alchemy.com/faucets/ethereum-sepolia
#   https://cloud.google.com/application/web3/faucet/ethereum/sepolia
#   https://sepolia-faucet.pk910.de  (proof-of-work mining in the browser)
npm run fund            # mint 10 test USDC (open mint) -> approve -> depositUSDC(5 USDC)
npm run gate            # one paid CRYPTO_PRICE_USD ask, evidence -> ../gate-ask-result.md
npm start               # http://localhost:8931
npm run brief           # CLI version
npm test                # unit tests (composer, flagging, demo honesty)
npm run smoke           # boots the server and checks /api/health + /api/brief
npm run probe           # schema + signed-attempt probe of all 7 Intents
```

Without a funded escrow the app runs in **DEMO MODE**: sample figures, clearly
labelled, $0.00, **zero receipts — receipts are never faked**. `/api/health` reports
exactly why live mode is off.

## Costs & limits

- Each ask signs for a max budget of 0.26 test USDC (the node max); actual billing
  is ~0.01 test USDC per Miner whose answer is used. A full brief (≤5 prices +
  5 supporting asks + ≤3 fact-checks) costs roughly **0.10–0.35 test USDC**.
- Spend caps: per-ask cap 0.26 USDC; in-process daily cap 2 USDC (env-tunable).
- The signing key lives server-side only, in `app/.env` (gitignored, chmod 600).

## Limitations (honest)

- Testnet only; Miner answer quality varies by Intent — unusable answers are
  dropped and shown as unavailable, not papered over.
- Epoch delivery proofs (`GET /v1/blocks/{epoch}/deliveries/{receipt_hash}`) appear
  only after the epoch closes (up to ~3h on testnet); the `receipt_hash` itself is
  immediate evidence.
- Escrow funded 26 Nov 2026 (5 test USDC deposited; Gate Ask passed with
  receipt `0x3f88b550…589a`, epoch 62; first live brief: 13 asks · 13 receipts ·
  $0.13 — see `../evidence/`). One operational quirk: after `depositUSDC`, the
  node's ask path lagged ~20 minutes before it would spend against the balance,
  even though the ledger endpoint showed the funds immediately. Wait ~15–25 min
  after depositing before the first ask.
