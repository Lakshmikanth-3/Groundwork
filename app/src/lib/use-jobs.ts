import { useQuery } from '@tanstack/react-query'
import { address, getBase58Decoder, getBase64Encoder, type Address, type Base58EncodedBytes } from '@solana/kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import {
  fetchAllMaybeJob,
  fetchMaybeClaim,
  fetchMaybeJob,
  findClaimPda,
  getClaimDecoder,
  getClaimDiscriminatorBytes,
  getClaimSize,
  GROUNDWORK_PROGRAM_ADDRESS,
  type Job,
} from '@project/anchor'

/** On-chain Job accounts (escrow, slots, deadline) for the given job addresses. */
export function useJobsOnChain(jobs: string[]) {
  const { client } = useMobileWallet()
  return useQuery({
    enabled: jobs.length > 0,
    queryKey: ['jobs-onchain', jobs.slice().sort().join(',')],
    queryFn: async () => {
      const accounts = await fetchAllMaybeJob(client.rpc, jobs.map((j) => address(j)))
      const out: Record<string, Job> = {}
      accounts.forEach((a) => {
        if (a.exists) out[a.address] = a.data
      })
      return out
    },
    refetchInterval: 20_000,
  })
}

export function useJob(job: string) {
  const { client } = useMobileWallet()
  return useQuery({
    queryKey: ['job', job],
    queryFn: async () => {
      const a = await fetchMaybeJob(client.rpc, address(job))
      return a.exists ? a.data : null
    },
    refetchInterval: 8_000,
  })
}

/** The claim for (job, identity). Identity is the worker's wallet (or SGT mint on Seeker). */
export function useClaim(job: string, identity: Address | undefined) {
  const { client } = useMobileWallet()
  return useQuery({
    enabled: !!identity,
    queryKey: ['claim', job, identity],
    queryFn: async () => {
      const [pda] = await findClaimPda({ job: address(job), identity: identity! })
      const a = await fetchMaybeClaim(client.rpc, pda)
      return { address: pda, data: a.exists ? a.data : null }
    },
    refetchInterval: 6_000,
  })
}

/** Every claim this wallet has made, with its job, read straight from the program. */
export function useMyClaims(worker: Address | undefined) {
  const { client } = useMobileWallet()
  return useQuery({
    enabled: !!worker,
    queryKey: ['my-claims', worker],
    queryFn: async () => {
      // Claim layout: discriminator (8), job (32), worker (32), ...
      const found = await client.rpc
        .getProgramAccounts(GROUNDWORK_PROGRAM_ADDRESS, {
          encoding: 'base64',
          filters: [
            { dataSize: BigInt(getClaimSize()) },
            { memcmp: { offset: 0n, encoding: 'base58', bytes: getBase58Decoder().decode(getClaimDiscriminatorBytes()) as Base58EncodedBytes } },
            { memcmp: { offset: 40n, encoding: 'base58', bytes: worker! as string as Base58EncodedBytes } },
          ],
        })
        .send()
      const claims = found.map((a) => getClaimDecoder().decode(getBase64Encoder().encode(a.account.data[0])))
      const jobs = claims.length ? await fetchAllMaybeJob(client.rpc, claims.map((c) => c.job)) : []
      return claims
        .flatMap((claim, i) => {
          const job = jobs[i]
          return job.exists ? [{ claim, job: job.data }] : []
        })
        .sort((a, b) => Number(b.claim.acceptedAt - a.claim.acceptedAt))
    },
    refetchInterval: 20_000,
  })
}
