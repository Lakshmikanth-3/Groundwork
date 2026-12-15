import {
  appendTransactionMessageInstructions,
  assertIsTransactionMessageWithSingleSendingSigner,
  createTransactionMessage,
  getBase58Decoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signAndSendTransactionMessageWithSigners,
  signature,
  type Instruction,
  type TransactionSigner,
} from '@solana/kit'
import {
  createRecentSignatureConfirmationPromiseFactory,
  getTimeoutPromise,
  waitForRecentTransactionConfirmationUntilTimeout,
} from '@solana/transaction-confirmation'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { AppState } from 'react-native'
import { withTimeout } from './api'

// Signs and sends instructions through the wallet with Mobile Wallet Adapter
// (Seed Vault on Seeker). Generalizes the template's counter sender to many
// instructions in one transaction, e.g. [approve, ed25519 price note, settle].
export function useSendInstructions() {
  const { account, client, getTransactionSigner } = useMobileWallet()

  return async function send(build: (signer: TransactionSigner) => Promise<Instruction[]>) {
    if (!account) throw new Error('Connect a wallet first')
    const {
      context: { slot: minContextSlot },
      value: latestBlockhash,
    } = await withTimeout((abortSignal) => client.rpc.getLatestBlockhash().send({ abortSignal }), 20_000)
    const signer = getTransactionSigner(account.address, minContextSlot)
    const instructions = await build(signer)

    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    )
    assertIsTransactionMessageWithSingleSendingSigner(message)
    const sig = signature(getBase58Decoder().decode(await signAndSendTransactionMessageWithSigners(message)))

    // Android blocks network access while the wallet is in front, so wait until this app is back.
    if (AppState.currentState !== 'active') {
      await new Promise<void>((resolve) => {
        const sub = AppState.addEventListener('change', (state) => {
          if (state === 'active') {
            sub.remove()
            resolve()
          }
        })
      })
    }
    await waitForRecentTransactionConfirmationUntilTimeout({
      commitment: 'confirmed',
      getRecentSignatureConfirmationPromise: createRecentSignatureConfirmationPromiseFactory(client),
      getTimeoutPromise,
      signature: sig,
    })
    return sig
  }
}
