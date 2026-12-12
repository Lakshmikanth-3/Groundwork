import {
  address,
  appendTransactionMessageInstructions,
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  createTransactionMessage,
  createKeyPairFromBytes,
  createKeyPairSignerFromBytes,
  generateKeyPair,
  generateKeyPairSigner,
  lamports,
  getAddressEncoder,
  getAddressFromPublicKey,
  getI64Encoder,
  getU64Encoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signBytes,
  signTransactionMessageWithSigners,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  type Address,
  type Instruction,
  type KeyPairSigner,
} from '@solana/kit'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { getCreateAccountInstruction, getTransferSolInstruction } from '@solana-program/system'
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getInitializeMint2Instruction,
  getMintSize,
  getMintToInstruction,
  getTransferCheckedInstruction,
  fetchToken,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  ClaimStatus,
  ProofType,
  fetchClaim,
  fetchJob,
  fetchMaybeConfig,
  findConfigPda,
  findClaimPda,
  findJobPda,
  getAcceptSlotInstructionAsync,
  getApproveInstruction,
  getCreateJobInstructionAsync,
  getDisputeInstruction,
  getInitializeConfigInstructionAsync,
  getRefundUnclaimedInstructionAsync,
  getReleaseAfterTimeoutInstructionAsync,
  getSettleInstructionAsync,
  getSubmitClaimInstruction,
} from '../src'

const rpcUrl = process.env.ANCHOR_PROVIDER_URL ?? 'https://api.devnet.solana.com'
// Public devnet rate-limits bursts (HTTP 429); retry with backoff.
const baseTransport = createDefaultRpcTransport({ url: rpcUrl })
const rpc = createSolanaRpcFromTransport((async (args: Parameters<typeof baseTransport>[0]) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await baseTransport(args)
    } catch (e) {
      if (attempt >= 8 || !String((e as Error).message).includes('429')) throw e
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt))
    }
  }
}) as typeof baseTransport)

const ED25519_PROGRAM = address('Ed25519SigVerify111111111111111111111111111')
const DECIMALS = 6
const MAX_PRICE_AGE = 60n
const DISPUTE_WINDOW = 20n // matches the devnet config (24h in production)
const USD_15 = 15_000_000n // micro-USD
const PRICE_1C = 10_000_000_000n // $0.01 per token, scaled 1e12
const TOKENS_PER_SLOT = 1_620_000_000n // 1,500 tokens for $15 + 8% buffer
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const now = () => BigInt(Math.floor(Date.now() / 1000))

async function send(payer: KeyPairSigner, instructions: Instruction[]) {
  const { value: blockhash } = await rpc.getLatestBlockhash().send()
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  )
  const tx = await signTransactionMessageWithSigners(message)
  // Confirm by HTTP polling: public devnet WebSockets drop under load.
  // Preflight simulation is on, so a failing program surfaces its logs here.
  await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: 'base64' }).send()
  const signature = getSignatureFromTransaction(tx)
  for (let i = 0; i < 45; i++) {
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    const status = value[0]
    if (status?.err) throw new Error(`transaction failed: ${JSON.stringify(status.err)}`)
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return
    await sleep(1000)
  }
  throw new Error(`transaction not confirmed: ${signature}`)
}

/** The backend's price note, checked on-chain via the Ed25519 precompile. */
async function priceNoteIx(signer: CryptoKeyPair, job: Address, mint: Address, priceE12: bigint, ts: bigint) {
  const enc = getAddressEncoder()
  const msg = new Uint8Array(80)
  msg.set(enc.encode(job), 0)
  msg.set(enc.encode(mint), 32)
  msg.set(getU64Encoder().encode(priceE12), 64)
  msg.set(getI64Encoder().encode(ts), 72)
  const sig = await signBytes(signer.privateKey, msg)
  const pubkey = enc.encode(await getAddressFromPublicKey(signer.publicKey))

  const data = new Uint8Array(16 + 64 + 32 + 80)
  const view = new DataView(data.buffer)
  data[0] = 1 // one signature
  const offsets = [16, 0xffff, 80, 0xffff, 112, 80, 0xffff]
  offsets.forEach((v, i) => view.setUint16(2 + i * 2, v, true))
  data.set(sig, 16)
  data.set(pubkey, 80)
  data.set(msg, 112)
  return { programAddress: ED25519_PROGRAM, accounts: [], data } as Instruction
}

async function createMint(payer: KeyPairSigner, decimals: number) {
  const mint = await generateKeyPairSigner()
  const space = BigInt(getMintSize())
  const rent = await rpc.getMinimumBalanceForRentExemption(space).send()
  await send(payer, [
    getCreateAccountInstruction({ payer, newAccount: mint, lamports: rent, space, programAddress: TOKEN_PROGRAM_ADDRESS }),
    getInitializeMint2Instruction({ mint: mint.address, decimals, mintAuthority: payer.address }),
  ])
  return mint.address
}

async function mintTo(payer: KeyPairSigner, mint: Address, owner: Address, amount: bigint) {
  const [ata] = await findAssociatedTokenPda({ mint, owner, tokenProgram: TOKEN_PROGRAM_ADDRESS })
  await send(payer, [
    await getCreateAssociatedTokenIdempotentInstructionAsync({ payer, mint, owner }),
    getMintToInstruction({ mint, token: ata, mintAuthority: payer, amount }),
  ])
  return ata
}

/** Expects the transaction to fail with this text in the program logs (e.g. an Anchor error name). */
async function expectFail(tx: Promise<unknown>, reason: string) {
  const err = await tx.then(
    () => null,
    (e: unknown) => e,
  )
  expect(err, `expected failure: ${reason}`).not.toBeNull()
  const e = err as { message?: string; context?: { logs?: string[] }; cause?: { context?: { logs?: string[] } } }
  const logs = [...(e.context?.logs ?? []), ...(e.cause?.context?.logs ?? []), e.message ?? ''].join('\n')
  expect(logs).toContain(reason)
}

const balance = async (ata: Address) => (await fetchToken(rpc, ata)).data.amount
// Unique per run, so reruns against devnet never collide with earlier jobs.
let nextJobId = BigInt(Date.now()) * 1000n
const readKey = (path: string) => new Uint8Array(JSON.parse(readFileSync(path, 'utf8')))

// Devnet airdrops are rate-limited, so test wallets are funded from the CLI wallet.
let bank: KeyPairSigner
async function createFundedSigner(sol = 0.05) {
  const signer = await generateKeyPairSigner()
  await send(bank, [
    getTransferSolInstruction({ source: bank, destination: signer.address, amount: lamports(BigInt(sol * 1e9)) }),
  ])
  return signer
}

describe('groundwork', () => {
  let poster: KeyPairSigner
  let worker: KeyPairSigner
  let mint: Address
  let posterAta: Address
  let priceSigner: CryptoKeyPair

  beforeAll(async () => {
    bank = await createKeyPairSignerFromBytes(readKey(`${homedir()}/.config/solana/id.json`))
    poster = await createFundedSigner(0.3)
    worker = await createFundedSigner(0.1)
    priceSigner = await createKeyPairFromBytes(readKey('../../backend/.secrets/price-signer.json'))
    mint = await createMint(poster, DECIMALS)
    posterAta = await mintTo(poster, mint, poster.address, 1_000_000_000_000n)
    const [configPda] = await findConfigPda()
    const existing = await fetchMaybeConfig(rpc, configPda)
    if (existing.exists) {
      expect(existing.data.priceSigner).toEqual(await getAddressFromPublicKey(priceSigner.publicKey))
      expect(existing.data.disputeWindowSecs).toEqual(DISPUTE_WINDOW)
      return
    }
    await send(bank, [
      await getInitializeConfigInstructionAsync({
        admin: bank,
        priceSigner: await getAddressFromPublicKey(priceSigner.publicKey),
        maxPriceAgeSecs: MAX_PRICE_AGE,
        disputeWindowSecs: DISPUTE_WINDOW,
      }),
    ])
  })

  async function postJob({ slots = 1, deadlineIn = 3600n } = {}) {
    const jobId = nextJobId++
    const [job] = await findJobPda({ poster: poster.address, jobId })
    await send(poster, [
      await getCreateJobInstructionAsync({
        poster,
        mint,
        posterTokenAccount: posterAta,
        job,
        jobId,
        usdPriceMicro: USD_15,
        tokensPerSlot: TOKENS_PER_SLOT,
        slots,
        deadline: now() + deadlineIn,
        geoCommit: new Uint8Array(32).fill(7),
        proofType: ProofType.PhotoWithCode,
      }),
    ])
    return job
  }

  async function acceptAndSubmit(job: Address, who: KeyPairSigner = worker) {
    await send(who, [await getAcceptSlotInstructionAsync({ worker: who, job, identity: who.address })])
    const [claim] = await findClaimPda({ job, identity: who.address })
    await send(who, [getSubmitClaimInstruction({ worker: who, job, claim, photoHash: new Uint8Array(32).fill(9) })])
    return claim
  }

  async function settleIx(job: Address, claim: Address, who: KeyPairSigner = worker) {
    return getSettleInstructionAsync({ payer: poster, job, claim, mint, worker: who.address, poster: poster.address })
  }

  it('escrows the deposit when a job is posted', async () => {
    const job = await postJob({ slots: 2 })
    const [vault] = await findAssociatedTokenPda({ mint, owner: job, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    expect(await balance(vault)).toEqual(TOKENS_PER_SLOT * 2n)
    expect((await fetchJob(rpc, job)).data.slotsTotal).toEqual(2)
  })

  it('pays the worker tokens worth the dollar price at the new price and returns the surplus', async () => {
    const job = await postJob()
    const claim = await acceptAndSubmit(job)
    await send(poster, [getApproveInstruction({ poster, job, claim })])

    const posterBefore = await balance(posterAta)
    const price = (PRICE_1C * 96n) / 100n // price fell 4%
    await send(poster, [await priceNoteIx(priceSigner, job, mint, price, now()), await settleIx(job, claim)])

    const [workerAta] = await findAssociatedTokenPda({ mint, owner: worker.address, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    expect(await balance(workerAta)).toEqual(1_562_500_000n) // 1,562.5 tokens = $15.00
    expect((await balance(posterAta)) - posterBefore).toEqual(TOKENS_PER_SLOT - 1_562_500_000n)
    expect((await fetchClaim(rpc, claim)).data.status).toEqual(ClaimStatus.Paid)
  })

  it('refuses a payout above the escrowed cap', async () => {
    const job = await postJob()
    const claim = await acceptAndSubmit(job)
    await send(poster, [getApproveInstruction({ poster, job, claim })])
    const crashed = (PRICE_1C * 90n) / 100n // $15 now needs 1,666 tokens > 1,620 escrowed
    await expectFail(send(poster, [await priceNoteIx(priceSigner, job, mint, crashed, now()), await settleIx(job, claim)]), 'PayoutAboveCap')
  })

  it('refuses a price note from the wrong signer', async () => {
    const job = await postJob()
    const claim = await acceptAndSubmit(job)
    await send(poster, [getApproveInstruction({ poster, job, claim })])
    const impostor = await generateKeyPair()
    await expectFail(send(poster, [await priceNoteIx(impostor, job, mint, PRICE_1C, now()), await settleIx(job, claim)]), 'WrongPriceSigner')
  })

  it('refuses a stale price note', async () => {
    const job = await postJob()
    const claim = await acceptAndSubmit(job)
    await send(poster, [getApproveInstruction({ poster, job, claim })])
    const old = now() - MAX_PRICE_AGE - 30n
    await expectFail(send(poster, [await priceNoteIx(priceSigner, job, mint, PRICE_1C, old), await settleIx(job, claim)]), 'StalePriceNote')
  })

  it('refuses a price note signed for a different job', async () => {
    const job = await postJob()
    const other = await postJob()
    const claim = await acceptAndSubmit(job)
    await send(poster, [getApproveInstruction({ poster, job, claim })])
    await expectFail(send(poster, [await priceNoteIx(priceSigner, other, mint, PRICE_1C, now()), await settleIx(job, claim)]), 'PriceNoteMismatch')
  })

  it('refuses settle without poster approval', async () => {
    const job = await postJob()
    const claim = await acceptAndSubmit(job)
    await expectFail(send(poster, [await priceNoteIx(priceSigner, job, mint, PRICE_1C, now()), await settleIx(job, claim)]), 'InvalidClaimState')
  })

  it('refuses a second claim by the same Seeker, even from another wallet', async () => {
    const sgtMint = await createMint(poster, 0)
    const sgtAta = await mintTo(poster, sgtMint, worker.address, 1n)
    const job = await postJob({ slots: 3 })

    await send(worker, [
      await getAcceptSlotInstructionAsync({ worker, job, identity: sgtMint, sgtTokenAccount: sgtAta }),
    ])
    const [claim] = await findClaimPda({ job, identity: sgtMint })
    expect((await fetchClaim(rpc, claim)).data.sgtVerified).toBe(true)

    // Same wallet again.
    await expectFail(send(worker, [await getAcceptSlotInstructionAsync({ worker, job, identity: sgtMint, sgtTokenAccount: sgtAta })]), 'already in use')

    // Move the SGT to a fresh wallet and try again.
    const wallet2 = await createFundedSigner()
    const [ata2] = await findAssociatedTokenPda({ mint: sgtMint, owner: wallet2.address, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    await send(worker, [
      await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: worker, mint: sgtMint, owner: wallet2.address }),
      getTransferCheckedInstruction({ source: sgtAta, mint: sgtMint, destination: ata2, authority: worker, amount: 1n, decimals: 0 }),
    ])
    await expectFail(send(wallet2, [
        await getAcceptSlotInstructionAsync({ worker: wallet2, job, identity: sgtMint, sgtTokenAccount: ata2 }),
      ]), 'already in use')
  })

  it('refuses an SGT identity the worker does not hold', async () => {
    const sgtMint = await createMint(poster, 0)
    const job = await postJob()
    await expectFail(send(worker, [await getAcceptSlotInstructionAsync({ worker, job, identity: sgtMint })]), 'InvalidIdentity')
  })

  it('blocks release while disputed, and releases an unanswered claim after the window', async () => {
    const job = await postJob({ slots: 2 })
    const disputed = await acceptAndSubmit(job)
    await send(poster, [getDisputeInstruction({ poster, job, claim: disputed })])
    await sleep(Number(DISPUTE_WINDOW + 1n) * 1000)
    await expectFail(send(poster, [await getReleaseAfterTimeoutInstructionAsync({ job, claim: disputed })]), 'InvalidClaimState')

    const worker2 = await createFundedSigner()
    const quiet = await acceptAndSubmit(job, worker2)
    await expectFail(send(poster, [await getReleaseAfterTimeoutInstructionAsync({ job, claim: quiet })]), 'DisputeWindowOpen')
    await sleep(Number(DISPUTE_WINDOW + 1n) * 1000)
    await send(poster, [await getReleaseAfterTimeoutInstructionAsync({ job, claim: quiet })])
    expect((await fetchClaim(rpc, quiet)).data.status).toEqual(ClaimStatus.Approved)
  })

  it('refunds unclaimed slots only after the deadline, keeping open claims reserved', async () => {
    const job = await postJob({ slots: 3, deadlineIn: 8n })
    await acceptAndSubmit(job) // one open claim keeps its tokens
    const refund = async () =>
      send(poster, [await getRefundUnclaimedInstructionAsync({ poster, job, mint, posterTokenAccount: posterAta })])
    await expectFail(refund(), 'DeadlineNotPassed')

    await sleep(12000)
    const before = await balance(posterAta)
    await refund()
    expect((await balance(posterAta)) - before).toEqual(TOKENS_PER_SLOT * 2n)
    const [vault] = await findAssociatedTokenPda({ mint, owner: job, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    expect(await balance(vault)).toEqual(TOKENS_PER_SLOT)
  })
})
