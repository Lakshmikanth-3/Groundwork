// Checks that the key files in .secrets belong to the deployed program: node check-keys.js
// Prints public addresses only, never the secret keys.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const expected = {
  'deployer.json': '8voZwqnd9z2ELAD86Ma4sao4H4aCA3wx99RZMF2dZEhv',
  'price-signer.json': 'EiBNqngFHnzdZYGzvaGRizmpp1C48biZbCSHdRw1pGnL',
  'faucet.json': 'CNQH1PwtFWBhYe2PEZLhA5uFXodxFV9PUYhUmdnHoRf8',
}
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function base58(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'))
  let out = ''
  for (; n > 0n; n /= 58n) out = ALPHABET[Number(n % 58n)] + out
  for (let i = 0; bytes[i] === 0; i++) out = '1' + out
  return out
}

const dir = process.argv[2] ?? join(fileURLToPath(new URL('.', import.meta.url)), '.secrets')
let ok = 0
for (const [name, address] of Object.entries(expected)) {
  const file = join(dir, name)
  if (!existsSync(file)) {
    console.log(`MISSING  ${name}  (need ${address})`)
    continue
  }
  let found
  try {
    const bytes = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(bytes) || bytes.length !== 64) throw new Error()
    found = base58(Uint8Array.from(bytes).slice(32))
  } catch {
    console.log(`BAD      ${name}  (not a 64-number keypair file)`)
    continue
  }
  if (found === address) ok++
  console.log(found === address ? `OK       ${name}` : `WRONG    ${name}  is ${found}, need ${address}`)
}
console.log(`${ok}/3 keys ready`)
