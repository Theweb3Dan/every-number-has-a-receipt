import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { SEPOLIA_RPC } from './config.js';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env loader (no dotenv dependency): KEY=VALUE lines.
export function loadEnv() {
  const envPath = join(appRoot, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

export function getAccount() {
  loadEnv();
  const pk = process.env.PRIVATE_KEY;
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    throw new Error('PRIVATE_KEY missing or malformed in app/.env (testnet burner only)');
  }
  return privateKeyToAccount(pk);
}

export function clients(account) {
  const transport = http(SEPOLIA_RPC, { timeout: 30_000, retryCount: 2, retryDelay: 1000 });
  return {
    public: createPublicClient({ chain: sepolia, transport }),
    wallet: createWalletClient({ account, chain: sepolia, transport }),
  };
}
