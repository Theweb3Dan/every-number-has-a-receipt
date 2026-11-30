// Fund the burner escrow: mint test USDC -> approve -> depositUSDC. Sepolia testnet only.
// Usage: npm run fund -- [depositUsdc]   (default: mint 10, deposit 5)
import { balances, fundEscrow, mintUsdc } from '../src/fund.js';
import { clients, getAccount } from '../src/wallet.js';

const account = getAccount();
const c = clients(account);
const pub = c.public;
const deposit = Math.round(Number(process.argv[2] || 5) * 1e6);

console.log('Wallet:', account.address);
let b = await balances(pub, account);
console.log('Before: ETH(wei)=%s USDC(uUSDC)=%s ledger=%s', b.ethWei, b.usdcUusdc, JSON.stringify(b.ledger));
if (BigInt(b.ethWei) === 0n) {
  console.error('\nBLOCKED: wallet has 0 Sepolia ETH — cannot pay gas for mint/approve/deposit.');
  console.error('Get free Sepolia ETH (browser, ~2 min) to this address: ' + account.address);
  console.error(' - https://www.alchemy.com/faucets/ethereum-sepolia (account sign-in)');
  console.error(' - https://cloud.google.com/application/web3/faucet/ethereum/sepolia (Google sign-in)');
  console.error(' - https://sepolia-faucet.pk910.de (proof-of-work mining in browser)');
  process.exit(2);
}
if (BigInt(b.usdcUusdc) < BigInt(deposit)) {
  const mintAmt = deposit * 2;
  console.log(`Minting ${mintAmt} uUSDC test USDC…`);
  console.log(await mintUsdc(c, account, mintAmt));
}
console.log(`Depositing ${deposit} uUSDC into escrow…`);
console.log(await fundEscrow(c, account, deposit));
b = await balances(pub, account);
console.log('After: ETH(wei)=%s USDC(uUSDC)=%s ledger=%s', b.ethWei, b.usdcUusdc, JSON.stringify(b.ledger));
