// Funding: mint test USDC (open mint), approve Diamond, depositUSDC into escrow.
// All Ethereum Sepolia testnet. Amounts in micro-USDC (6 decimals).
import { DIAMOND, ERC20_ABI, LEDGER_ABI, USDC } from './config.js';
import { ledgerAccount } from './escrow.js';

export async function balances(pub, account) {
  const [eth, usdc] = await Promise.all([
    pub.getBalance({ address: account.address }),
    pub.readContract({ address: USDC, abi: ERC20_ABI, functionName: 'balanceOf', args: [account.address] }),
  ]);
  let ledger = null;
  try { ledger = await ledgerAccount(account.address); } catch { /* node ledger view optional */ }
  return { ethWei: eth.toString(), usdcUusdc: usdc.toString(), ledger };
}

export async function mintUsdc({ public: pub, wallet }, account, amountUusdc) {
  const hash = await wallet.writeContract({
    address: USDC, abi: ERC20_ABI, functionName: 'mint', args: [account.address, BigInt(amountUusdc)],
  });
  const rcpt = await pub.waitForTransactionReceipt({ hash });
  return { hash, status: rcpt.status };
}

export async function fundEscrow({ public: pub, wallet }, account, amountUusdc) {
  const allowance = await pub.readContract({
    address: USDC, abi: ERC20_ABI, functionName: 'allowance', args: [account.address, DIAMOND],
  });
  const steps = [];
  if (allowance < BigInt(amountUusdc)) {
    const hash = await wallet.writeContract({
      address: USDC, abi: ERC20_ABI, functionName: 'approve', args: [DIAMOND, BigInt(amountUusdc)],
    });
    const rcpt = await pub.waitForTransactionReceipt({ hash });
    steps.push({ step: 'approve', hash, status: rcpt.status });
  }
  const hash = await wallet.writeContract({
    address: DIAMOND, abi: LEDGER_ABI, functionName: 'depositUSDC', args: [BigInt(amountUusdc)],
  });
  const rcpt = await pub.waitForTransactionReceipt({ hash });
  steps.push({ step: 'depositUSDC', hash, status: rcpt.status });
  return steps;
}
