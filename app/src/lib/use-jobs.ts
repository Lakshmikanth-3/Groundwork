import { useQuery } from '@tanstack/react-query'
import { address, type Address } from '@solana/kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { fetchAllMaybeJob, fetchMaybeClaim, fetchMaybeJob, findClaimPda, type Job } from '@project/anchor'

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
