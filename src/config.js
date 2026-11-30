// Shared constants. TESTNET ONLY — Ethereum Sepolia. Nothing here touches mainnet.
export const NODE = process.env.TELEGRAPH_NODE || 'https://devnode.telegraphprotocol.com';
export const ENGINE = `${NODE}/engine`;
export const SEPOLIA_RPC = process.env.SEPOLIA_RPC || 'https://ethereum-sepolia-rpc.publicnode.com';
export const SEPOLIA_CHAIN_ID = 11155111;

export const USDC = '0xcc194e1a843B658526D0D5C431f670028582Ae17'; // Telegraph test USDC (Sepolia)
export const DIAMOND = '0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b'; // escrow Diamond (current)

export const MAX_BUDGET_UUSDC = Number(process.env.MAX_BUDGET_UUSDC || 260000); // node max per ask
export const DAILY_CAP_UUSDC = Number(process.env.DAILY_CAP_UUSDC || 2000000);

export const ERC20_ABI = [
  { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 'spender', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }], outputs: [{ type: 'uint256' }] },
];
export const LEDGER_ABI = [
  { type: 'function', name: 'depositUSDC', stateMutability: 'nonpayable', inputs: [{ name: 'amount', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'ledgerAccount', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }] },
];

export function uusdcToUsd(u) {
  const n = Number(u || 0) / 1e6;
  return '$' + n.toFixed(n < 0.1 ? 4 : 2);
}
