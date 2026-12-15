// Devnet test-token faucet: a little SOL for fees plus a test community token,
// so a judge can post and complete a job without any other setup. The default $15 job
// escrows about 9M tokens at the BONK price, so one claim covers roughly five of them.
import {
  address,
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from '@solana/kit'
import { getTransferSolInstruction } from '@solana-program/system'
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstructionAsync, getMintToInstruction, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token'

export async function createFaucet({ rpcUrl, secretJson, mint, solPerClaim = 0.05, tokensPerClaim = 50_000_000, decimals = 6 }) {
  const rpc = createSolanaRpc(rpcUrl)
  const signer = await createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(secretJson)))
  const mintAddr = address(mint)

  return {
    address: signer.address,
    mint,
    async fund(wallet) {
      const owner = address(wallet)
      const [ata] = await findAssociatedTokenPda({ mint: mintAddr, owner, tokenProgram: TOKEN_PROGRAM_ADDRESS })
      const instructions = [
        getTransferSolInstruction({ source: signer, destination: owner, amount: lamports(BigInt(Math.round(solPerClaim * 1e9))) }),
        await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: signer, mint: mintAddr, owner }),
        getMintToInstruction({ mint: mintAddr, token: ata, mintAuthority: signer, amount: BigInt(tokensPerClaim) * 10n ** BigInt(decimals) }),
      ]
      const { value: blockhash } = await rpc.getLatestBlockhash().send()
      const tx = await signTransactionMessageWithSigners(
        pipe(
          createTransactionMessage({ version: 0 }),
          (m) => setTransactionMessageFeePayerSigner(signer, m),
          (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
          (m) => appendTransactionMessageInstructions(instructions, m),
        ),
      )
      await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: 'base64' }).send()
      const signature = getSignatureFromTransaction(tx)
      for (let i = 0; i < 30; i++) {
        const { value } = await rpc.getSignatureStatuses([signature]).send()
        if (value[0]?.err) throw new Error('Faucet transaction failed')
        if (value[0]?.confirmationStatus === 'confirmed' || value[0]?.confirmationStatus === 'finalized') return signature
        await new Promise((r) => setTimeout(r, 1000))
      }
      throw new Error('Faucet transaction not confirmed yet')
    },
  }
}
