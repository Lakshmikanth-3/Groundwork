import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { openURL } from 'expo-linking'
import { Image, Text, View } from 'react-native'
import { address, type Address } from '@solana/kit'
import { findAssociatedTokenPda } from '@solana-program/token'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import {
  ClaimStatus,
  fetchConfig,
  fetchMaybeClaim,
  findClaimPda,
  findConfigPda,
  getAcceptSlotInstructionAsync,
  getApproveInstruction,
  getDisputeInstruction,
  getRefundUnclaimedInstructionAsync,
  getReleaseAfterTimeoutInstructionAsync,
  type Claim,
} from '@project/anchor'
import { HealthCard } from '../../components/health-card'
import { LinearGradient } from 'expo-linear-gradient'
import { Attribution, Button, Card, ErrorText, H2, Icon, P, Pill, Row, Screen } from '../../components/ui'
import { NETWORK_LABEL } from '../../lib/config'
import { colors, gradients } from '../../lib/theme'
import { useNetwork } from '../../features/network/use-network'
import { api, ApiError, type Proof } from '../../lib/api'
import { FEE_PERCENT, feeOf, fmtDistance, fmtTokens, fmtUsd, fromBaseUnits, getMintInfo, settleInstructions, workerGets } from '../../lib/chain'
import { useClaim, useJob } from '../../lib/use-jobs'
import { useSendInstructions } from '../../lib/use-send-instructions'
import { useNow } from '../../lib/use-now'

const STATUS: Record<ClaimStatus, string> = {
  [ClaimStatus.Accepted]: 'Accepted — go do the job, then take the proof photo',
  [ClaimStatus.Submitted]: 'Proof submitted — waiting for the poster',
  [ClaimStatus.Approved]: 'Approved — payout pending',
  [ClaimStatus.Disputed]: 'Disputed by the poster',
  [ClaimStatus.Paid]: 'Paid',
  [ClaimStatus.UnderReview]: 'Disputed by the poster. Your pay stays locked while a reviewer checks the proof.',
  [ClaimStatus.Rejected]: 'The reviewer checked the proof and sided with the poster',
}

/** Dispute windows the reviewer gets before the worker can be paid anyway (REVIEW_WINDOWS in the program). */
const REVIEW_WINDOWS = 7

const fmtWait = (secs: number) =>
  secs < 120 ? `${secs} s` : secs < 7200 ? `${Math.ceil(secs / 60)} min` : `${Math.ceil(secs / 3600)} h`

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
        <Row label={isPoster ? 'Worker receives' : 'You receive'} value={fmtUsd(workerGets(usd))} />
        <Row label={`Platform fee (${FEE_PERCENT}%)`} value={fmtUsd(feeOf(usd))} />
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
              <GetPaid job={job} poster={j.poster} mint={j.mint} claimAddress={claim.data!.address} claim={c} onDone={refresh} />
              {c.status === ClaimStatus.Paid ? (
                <>
                  <Text className="text-2xl font-title text-emerald-400">
                    +{fmtTokens(fromBaseUnits(c.paidTokens, j.decimals))} {sym}
                  </Text>
                  <P muted>
                    Worth {fmtUsd((fromBaseUnits(c.paidTokens, j.decimals) * Number(c.paidPriceE12)) / 1e12)} at the settlement price of{' '}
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

/** Lets the worker collect without the poster: after approval, or once the poster (or reviewer) ran out of time. */
function GetPaid({
  job,
  poster,
  mint,
  claimAddress,
  claim,
  onDone,
}: {
  job: string
  poster: Address
  mint: Address
  claimAddress: Address
  claim: Claim
  onDone: () => void
}) {
  const { client } = useMobileWallet()
  const send = useSendInstructions()
  const now = useNow(2_000)
  const approved = claim.status === ClaimStatus.Approved
  const waiting = claim.status === ClaimStatus.Submitted || claim.status === ClaimStatus.UnderReview
  const config = useQuery({
    enabled: waiting,
    queryKey: ['config'],
    queryFn: async () => (await fetchConfig(client.rpc, (await findConfigPda())[0])).data,
  })
  // One signature: [release, Ed25519 price note, settle].
  const collect = useMutation({
    mutationFn: async () => {
      const note = await api.priceNote(job)
      return send(async (worker) => [
        ...(approved ? [] : [await getReleaseAfterTimeoutInstructionAsync({ job: address(job), claim: claimAddress })]),
        ...(await settleInstructions(client.rpc, note, { payer: worker, job: address(job), claim: claimAddress, mint, worker: worker.address, poster })),
      ])
    },
    onSettled: onDone,
  })
  if (!approved && !(waiting && config.data)) return <ErrorText error={config.error} />

  const review = claim.status === ClaimStatus.UnderReview
  const wait = approved ? 0 : Number(config.data!.disputeWindowSecs) * (review ? REVIEW_WINDOWS : 1)
  // A few spare seconds, because the chain clock can run behind the phone.
  const left = approved ? 0 : Math.ceil(Number(claim.submittedAt) + wait + 5 - now / 1000)
  return (
    <>
      <P muted>
        {approved
          ? 'You can collect your pay now.'
          : left > 0
            ? `If the ${review ? 'reviewer' : 'poster'} does not answer, you can collect your pay in ${fmtWait(left)}.`
            : `The ${review ? 'reviewer' : 'poster'} did not answer in time, so you can collect your pay yourself.`}
      </P>
      <Button label="Get paid" icon="cash" busy={collect.isPending} disabled={left > 0} onPress={() => collect.mutate()} />
      <ErrorText error={collect.error} />
    </>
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
      return send(async (poster) => [
        ...(alreadyApproved ? [] : [getApproveInstruction({ poster, job: address(job), claim: claim.data!.pda })]),
        ...(await settleInstructions(client.rpc, note, {
          payer: poster,
          job: address(job),
          claim: claim.data!.pda,
          mint: address(mint),
          worker: address(proof.worker),
          poster: poster.address,
        })),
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
      <Row label="Seeker ID" value={proof.seekerVerified ? 'Verified Seeker' : 'No Seeker token found'} />
      <Row label="Distance to pin" value={fmtDistance(proof.distanceM)} />
      {proof.gps ? <Row label="GPS" value={`${proof.gps.readings} readings, ±${proof.gps.accuracyM} m`} /> : null}
      <Row label="Taken" value={new Date(proof.takenAt).toLocaleString()} />
      {proof.flags.map((f) => (
        <View key={f} className="flex-row items-center gap-2">
          <Icon name="warning" size={14} color={colors.amber} />
          <Text className="font-body text-amber-300 text-sm flex-1">{f}</Text>
        </View>
      ))}
      <Row label="Status" value={status === undefined ? '…' : status === ClaimStatus.UnderReview ? 'Under review' : ClaimStatus[status]} />
      {status === ClaimStatus.UnderReview ? (
        <P muted>A reviewer is checking this proof. The tokens stay locked until they decide. With no decision in time, the worker is paid.</P>
      ) : null}
      {status === ClaimStatus.Rejected ? <P muted>The reviewer sided with you. These tokens come back with “Refund unclaimed” after the deadline.</P> : null}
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
              <P muted>A dispute does not cancel the pay. It locks the tokens until a reviewer checks the proof.</P>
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
