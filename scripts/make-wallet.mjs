// Generate a fresh TESTNET-ONLY burner wallet and store the key in app/.env (chmod 600).
// Prints only the address. Refuses to overwrite an existing PRIVATE_KEY.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(appRoot, '.env');
if (existsSync(envPath) && /PRIVATE_KEY=0x[0-9a-fA-F]{64}/.test(readFileSync(envPath, 'utf8'))) {
  console.log('app/.env already contains a PRIVATE_KEY — refusing to overwrite.');
  process.exit(1);
}
const pk = generatePrivateKey();
const account = privateKeyToAccount(pk);
const lines = [
  '# TESTNET-ONLY burner wallet for Telegraph escrow asks. Holds no real funds. Never commit.',
  `PRIVATE_KEY=${pk}`,
  'SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com',
  'TELEGRAPH_NODE=https://devnode.telegraphprotocol.com',
  'PORT=8931',
  '',
].join('\n');
writeFileSync(envPath, lines);
chmodSync(envPath, 0o600);
console.log('Burner wallet created. Address:', account.address);
console.log('Key stored only in app/.env (chmod 600). This wallet is for Ethereum Sepolia testnet ONLY.');
