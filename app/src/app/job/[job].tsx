import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { openURL } from 'expo-linking'
import { Image, Text, View } from 'react-native'
import { address } from '@solana/kit'
import { findAssociatedTokenPda } from '@solana-program/token'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import {
  ClaimStatus,
  fetchMaybeClaim,
  findClaimPda,
  getAcceptSlotInstructionAsync,
  getApproveInstruction,
  getDisputeInstruction,
  getRefundUnclaimedInstructionAsync,
  getReleaseAfterTimeoutInstructionAsync,
  getSettleInstructionAsync,
} from '@project/anchor'
import { HealthCard } from '../../components/health-card'
import { LinearGradient } from 'expo-linear-gradient'
import { Attribution, Button, Card, ErrorText, H2, Icon, P, Pill, Row, Screen } from '../../components/ui'
import { NETWORK_LABEL } from '../../lib/config'
import { colors, gradients } from '../../lib/theme'
import { useNetwork } from '../../features/network/use-network'
import { api, ApiError, type Proof } from '../../lib/api'
import { fmtTokens, fmtUsd, fromBaseUnits, getMintInfo, priceNoteInstruction } from '../../lib/chain'
import { useClaim, useJob } from '../../lib/use-jobs'
import { useSendInstructions } from '../../lib/use-send-instructions'
import { useNow } from '../../lib/use-now'

const STATUS: Record<ClaimStatus, string> = {
  [ClaimStatus.Accepted]: 'Accepted — go do the job, then take the proof photo',
  [ClaimStatus.Submitted]: 'Proof submitted — waiting for the poster',
  [ClaimStatus.Approved]: 'Approved — payout pending',
  [ClaimStatus.Disputed]: 'Disputed by the poster',
  [ClaimStatus.Paid]: 'Paid',
}

export default function JobScreen() {
  const { job } = useLocalSearchParams<{ job: string }>()
  const { account } = useMobileWallet()
  const { getExplorerUrl } = useNetwork()
  const qc = useQueryClient()
  const send = useSendInstructions()
  const onchain = useJob(job)
  const meta = useQuery({
    queryKey: ['job-meta', job],
    queryFn: async () => (await api.jobs({})).jobs.find((j) => j.job === job) ?? null,
  })
  const health = useQuery({
    enabled: !!onchain.data,
    queryKey: ['health', onchain.data?.mint],
    queryFn: () => api.health(onchain.data!.mint),
  })
  const claim = useClaim(job, account?.address)
  const now = useNow()
  const j = onchain.data
  const isPoster = !!account && !!j && j.poster === account.address
  const refresh = () => qc.invalidateQueries()

  const accept = useMutation({
    mutationFn: () =>
      send(async (worker) => [await getAcceptSlotInstructionAsync({ worker, job: address(job), identity: worker.address })]),
    onSettled: refresh,
  })

  if (!j) {
    return (
      <Screen>
        <P muted>{onchain.isLoading ? 'Loading job…' : `Job not found on ${NETWORK_LABEL}.`}</P>
        <ErrorText error={onchain.error} />
      </Screen>
    )
  }

  const usd = Number(j.usdPriceMicro) / 1e6
  const escrowed = fromBaseUnits(j.tokensPerSlot, j.decimals)
  const deadline = new Date(Number(j.deadline) * 1000)
  const expired = deadline.getTime() < now
  const c = claim.data?.data
  const sym = meta.data?.tokenSymbol ?? health.data?.token.symbol ?? ''

  return (
    <Screen>
      <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 20, gap: 10 }}>
        <View className="flex-row gap-2 flex-wrap">
          <Pill label={expired ? 'ENDED' : 'OPEN'} tone={expired ? 'bad' : 'good'} icon={expired ? 'time' : 'radio-button-on'} />
          <Pill label={`${j.slotsTotal - j.slotsTaken} OF ${j.slotsTotal} SLOTS LEFT`} tone="info" icon="people" />
        </View>
        <Text className="text-white text-2xl font-title leading-8">{meta.data?.title ?? 'Job'}</Text>
        <View className="flex-row items-end gap-2">
          <Text className="text-white text-4xl font-title">{fmtUsd(usd)}</Text>
          <Text className="text-emerald-200 font-title mb-1.5">paid in {sym}</Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <Icon name="calendar-outline" size={14} color={colors.green} />
          <Text className="font-body text-emerald-100/80 text-sm">
            {expired ? 'Ended' : 'Due'} {deadline.toLocaleString()}
          </Text>
        </View>
      </LinearGradient>
      {meta.data?.description ? <P>{meta.data.description}</P> : null}

      <Card>
        <Row label="Escrowed per worker" value={`${fmtTokens(escrowed)} ${sym}`} />
        <Row label="Paid out" value={`${j.slotsPaid} of ${j.slotsTotal}`} />
        <Row label="Proof required" value="In-app photo + one-time code + GPS" />
        {meta.data ? <Row label="Radius" value={`${meta.data.radiusM} m`} /> : null}
        {meta.data ? (
          <Button
            label="Directions"
            kind="ghost"
            icon="navigate-outline"
            onPress={() => void openURL(`https://www.google.com/maps/dir/?api=1&destination=${meta.data!.lat},${meta.data!.lng}`)}
          />
        ) : null}
        <Button label="View escrow on Solana Explorer" kind="ghost" icon="open-outline" onPress={() => void openURL(getExplorerUrl(`address/${job}`))} />
      </Card>

      {health.data ? <HealthCard health={health.data} /> : null}

      {isPoster ? (
        <PosterPanel job={job} mint={j.mint} poster={j.poster} expired={expired} openClaims={j.openClaims} onDone={refresh} />
      ) : (
        <Card>
          <H2>Your claim</H2>
          {c ? (
            <>
              <P>{STATUS[c.status]}</P>
              {c.status === ClaimStatus.Accepted ? (
                <Button
                  label="Take proof photo" icon="camera"
                  disabled={expired}
                  onPress={() => router.push({ pathname: '/capture', params: { job, claim: claim.data!.address } })}
                />
              ) : null}
              {c.status === ClaimStatus.Paid ? (
                <>
                  <Text className="text-2xl font-title text-emerald-400">
                    +{fmtTokens(fromBaseUnits(c.paidTokens, j.decimals))} {sym}
                  </Text>
                  <P muted>
                    Worth {fmtUsd(usd)} at the settlement price of{' '}
                    {fmtUsd(Number(c.paidPriceE12) / 1e12, Number(c.paidPriceE12) < 1e10 ? 8 : 4)} per token.
                  </P>
                  <Button
                    label="Swap payout to USDC (Jupiter)"
                    icon="swap-horizontal"
                    kind="secondary"
                    onPress={() =>
                      void openURL(`https://jup.ag/swap/${health.data?.referenceMint ?? j.mint}-EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`)
                    }
                  />
                  <Attribution />
                </>
              ) : null}
            </>
          ) : (
            <>
              <P muted>Accepting locks one slot for you on-chain. One claim per wallet per job.</P>
              <Button
                label="Accept job" icon="hand-right"
                busy={accept.isPending}
                disabled={!account || expired || j.slotsTaken >= j.slotsTotal || !health.data?.pass}
                onPress={() => accept.mutate()}
              />
            </>
          )}
          <ErrorText error={accept.error} />
        </Card>
      )}
    </Screen>
  )
}

function PosterPanel({
  job,
  mint,
  poster,
  expired,
  openClaims,
  onDone,
}: {
  job: string
  mint: string
  poster: string
  expired: boolean
  openClaims: number
  onDone: () => void
}) {
  const proofs = useQuery({ queryKey: ['proofs', job], queryFn: () => api.proofs(job), refetchInterval: 8_000 })
  const { client } = useMobileWallet()
  const send = useSendInstructions()
  const refund = useMutation({
    mutationFn: async () => {
      const { tokenProgram } = await getMintInfo(client.rpc, address(mint))
      const [posterTokenAccount] = await findAssociatedTokenPda({ mint: address(mint), owner: address(poster), tokenProgram })
      return send(async (signer) => [
        await getRefundUnclaimedInstructionAsync({ poster: signer, job: address(job), mint: address(mint), posterTokenAccount, tokenProgram }),
      ])
    },
    onSettled: onDone,
  })
  return (
    <>
      <H2>Submissions</H2>
      {proofs.data?.proofs.length === 0 ? <P muted>No proofs yet.</P> : null}
      {proofs.data?.proofs.map((p) => <ProofReview key={p.worker} job={job} mint={mint} proof={p} onDone={onDone} />)}
      <Card>
        <H2>Unclaimed slots</H2>
        <P muted>
          {expired
            ? `Refund every slot not tied to an open claim (${openClaims} open).`
            : 'After the deadline you can take back tokens for slots nobody completed.'}
        </P>
        <Button label="Refund unclaimed" kind="secondary" disabled={!expired} busy={refund.isPending} onPress={() => refund.mutate()} />
        <ErrorText error={refund.error} />
      </Card>
    </>
  )
}

function ProofReview({ job, mint, proof, onDone }: { job: string; mint: string; proof: Proof & { identity?: string }; onDone: () => void }) {
  const { client } = useMobileWallet()
  const send = useSendInstructions()
  const identity = address(proof.identity ?? proof.worker)
  const claim = useQuery({
    queryKey: ['claim', job, identity],
    queryFn: async () => {
      const [pda] = await findClaimPda({ job: address(job), identity })
      const a = await fetchMaybeClaim(client.rpc, pda)
      return { pda, data: a.exists ? a.data : null }
    },
    refetchInterval: 6_000,
  })
  const status = claim.data?.data?.status

  // Approve and pay in one signature: [approve, Ed25519 price note, settle].
  const approveAndPay = useMutation({
    mutationFn: async (alreadyApproved: boolean) => {
      const note = await api.priceNote(job)
      const { tokenProgram } = await getMintInfo(client.rpc, address(mint))
      return send(async (poster) => [
        ...(alreadyApproved ? [] : [getApproveInstruction({ poster, job: address(job), claim: claim.data!.pda })]),
        priceNoteInstruction(note),
        await getSettleInstructionAsync({
          payer: poster,
          job: address(job),
          claim: claim.data!.pda,
          mint: address(mint),
          worker: address(proof.worker),
          poster: poster.address,
          tokenProgram,
        }),
      ])
    },
    onSettled: onDone,
  })
  const dispute = useMutation({
    mutationFn: () => send(async (poster) => [getDisputeInstruction({ poster, job: address(job), claim: claim.data!.pda })]),
    onSettled: onDone,
  })
  const release = useMutation({
    mutationFn: () => send(async () => [await getReleaseAfterTimeoutInstructionAsync({ job: address(job), claim: claim.data!.pda })]),
    onSettled: onDone,
  })
  const paused = approveAndPay.error instanceof ApiError && approveAndPay.error.status === 409

  return (
    <Card tone={proof.flags.length ? 'warn' : 'plain'}>
      <Image source={{ uri: api.photoUrl(proof.photoUrl) }} className="w-full h-56 rounded-2xl" resizeMode="cover" />
      <Row label="Worker" value={`${proof.worker.slice(0, 4)}…${proof.worker.slice(-4)}`} />
      <Row label="Proof level" value={proof.proofLevel} />
      <Row label="Distance to pin" value={`${proof.distanceM} m`} />
      <Row label="Taken" value={new Date(proof.takenAt).toLocaleString()} />
      {proof.flags.map((f) => (
        <View key={f} className="flex-row items-center gap-2">
          <Icon name="warning" size={14} color={colors.amber} />
          <Text className="font-body text-amber-300 text-sm flex-1">{f}</Text>
        </View>
      ))}
      <Row label="Status" value={status === undefined ? '…' : ClaimStatus[status]} />
      {status === ClaimStatus.Submitted || status === ClaimStatus.Approved ? (
        <View className="gap-2">
          <Button
            label={status === ClaimStatus.Approved ? 'Pay at live price' : 'Approve and pay at live price'}
            icon="cash"
            busy={approveAndPay.isPending}
            onPress={() => approveAndPay.mutate(status === ClaimStatus.Approved)}
          />
          {status === ClaimStatus.Submitted ? (
            <>
              <Button label="Dispute" kind="danger" busy={dispute.isPending} onPress={() => dispute.mutate()} />
              <Button label="Release (dispute window passed)" kind="secondary" busy={release.isPending} onPress={() => release.mutate()} />
            </>
          ) : null}
        </View>
      ) : null}
      {paused ? (
        <Card tone="bad">
          <Text className="font-title text-rose-300">Payout paused: the token no longer passes the health check</Text>
          {(approveAndPay.error as ApiError).body?.failed?.map((c: { id: string; detail: string }) => (
            <Text key={c.id} className="font-body text-rose-300 text-sm">
              • {c.detail}
            </Text>
          ))}
          <Attribution />
        </Card>
      ) : (
        <ErrorText error={approveAndPay.error ?? dispute.error ?? release.error} />
      )}
    </Card>
  )
}
