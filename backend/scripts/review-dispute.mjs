// The reviewer's tool: lists disputed claims with their proof, and records a ruling on-chain.
//   node scripts/review-dispute.mjs                      list claims under review
//   node scripts/review-dispute.mjs <claim> worker       pay the worker
//   node scripts/review-dispute.mjs <claim> poster       let the poster take the tokens back
// Signs with the config admin key: ADMIN_PATH, or the Solana CLI wallet.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import {
  AccountRole, address, appendTransactionMessageInstructions, createKeyPairSignerFromBytes, createSolanaRpc, createTransactionMessage,
  getBase64EncodedWireTransaction, getProgramDerivedAddress, getSignatureFromTransaction, pipe,
  setTransactionMessageFeePayerSigner, setTransactionMessageLifetimeUsingBlockhash, signTransactionMessageWithSigners,
} from '@solana/kit'
import { base58Encode } from '../src/solana.js'

const RPC = process.env.SOLANA_RPC_URL ?? 'https://api.devnet.solana.com'
const API = process.env.API_URL ?? 'https://groundwork-backend-urpm.onrender.com'
const PROGRAM = address(process.env.PROGRAM_ID ?? 'HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ')
const UNDER_REVIEW = 5
const rpc = createSolanaRpc(RPC)
const disc = (name) => createHash('sha256').update(name).digest().subarray(0, 8)

// Claim layout: discriminator 8, job 32, worker 32, identity 32, sgt 1, status 1, photo_hash 32, ...
function decodeClaim(data) {
  if (!data.subarray(0, 8).equals(disc('account:Claim'))) throw new Error('That address is not a claim')
  return {
    job: base58Encode(data.subarray(8, 40)),
    worker: base58Encode(data.subarray(40, 72)),
    status: data[105],
    photoHash: data.subarray(106, 138).toString('hex'),
  }
}

async function list() {
  const found = await rpc
    .getProgramAccounts(PROGRAM, {
      encoding: 'base64',
      filters: [
        { memcmp: { offset: 0n, encoding: 'base58', bytes: base58Encode(disc('account:Claim')) } },
        { memcmp: { offset: 105n, encoding: 'base58', bytes: base58Encode([UNDER_REVIEW]) } },
      ],
    })
    .send()
  if (!found.length) return console.log('No claims under review.')
  const { jobs } = await (await fetch(`${API}/api/jobs`)).json()
  for (const { pubkey, account } of found) {
    const c = decodeClaim(Buffer.from(account.data[0], 'base64'))
    const meta = jobs.find((j) => j.job === c.job)
    const { proofs } = await (await fetch(`${API}/api/proofs?job=${c.job}`)).json()
    const proof = proofs?.find((p) => p.worker === c.worker)
    console.log(`\nClaim   ${pubkey}\nJob     ${meta ? `${meta.title}: ${meta.description}` : c.job}\nWorker  ${c.worker}`)
    if (!proof) {
      console.log('Proof   not on the server')
      continue
    }
    // The photo must be the one whose hash the worker signed on-chain.
    const photo = Buffer.from(await (await fetch(API + proof.photoUrl)).arrayBuffer())
    const same = createHash('sha256').update(photo).digest('hex') === c.photoHash
    console.log(`Photo   ${API}${proof.photoUrl}\n        ${same ? 'matches the hash on Solana' : 'DOES NOT MATCH the hash on Solana'}`)
    console.log(`Place   ${proof.distanceM} m from the pin\nTime    ${new Date(proof.takenAt).toISOString()}\nFlags   ${proof.flags.join('; ') || 'none'}`)
  }
}

async function rule(claim, payWorker) {
  const { value } = await rpc.getAccountInfo(claim, { encoding: 'base64' }).send()
  if (!value || value.owner !== PROGRAM) throw new Error('Claim not found')
  const c = decodeClaim(Buffer.from(value.data[0], 'base64'))
  if (c.status !== UNDER_REVIEW) throw new Error('This claim is not under review')
  const key = process.env.ADMIN_PATH ?? `${homedir()}/.config/solana/id.json`
  const admin = await createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(readFileSync(key, 'utf8'))))
  const [config] = await getProgramDerivedAddress({ programAddress: PROGRAM, seeds: ['config'] })
  const ix = {
    programAddress: PROGRAM,
    accounts: [
      { address: admin.address, role: AccountRole.READONLY_SIGNER, signer: admin },
      { address: config, role: AccountRole.READONLY },
      { address: address(c.job), role: AccountRole.WRITABLE },
      { address: claim, role: AccountRole.WRITABLE },
    ],
    data: new Uint8Array([...disc('global:resolve_dispute'), payWorker ? 1 : 0]),
  }
  const { value: blockhash } = await rpc.getLatestBlockhash().send()
  const tx = await signTransactionMessageWithSigners(
    pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(admin, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstructions([ix], m),
    ),
  )
  await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: 'base64' }).send()
  const signature = getSignatureFromTransaction(tx)
  for (let i = 0; i < 45; i++) {
    const { value: s } = await rpc.getSignatureStatuses([signature]).send()
    if (s[0]?.err) throw new Error(`Ruling failed: ${signature}`)
    if (s[0]?.confirmationStatus === 'confirmed' || s[0]?.confirmationStatus === 'finalized') {
      return console.log(`Ruled for the ${payWorker ? 'worker' : 'poster'}: ${signature}`)
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(`Ruling not confirmed yet: ${signature}`)
}

const [claim, side] = process.argv.slice(2)
if (!claim) await list()
else if (side === 'worker' || side === 'poster') await rule(address(claim), side === 'worker')
else throw new Error('Say who wins: worker or poster')
