import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Crypto from 'expo-crypto'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import * as Location from 'expo-location'
import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { Image, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { address, getBase64Encoder } from '@solana/kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { getSubmitClaimInstruction } from '@project/anchor'
import { Button, ErrorText, P } from '../components/ui'
import { api } from '../lib/api'
import { hexToBytes } from '../lib/chain'
import { useSendInstructions } from '../lib/use-send-instructions'

// In-app camera only (no gallery): photo + GPS + timestamp + one-time server code.
// The photo's SHA-256 goes on-chain in submit_claim, signed by the worker's wallet.
export default function Capture() {
  const { job, claim } = useLocalSearchParams<{ job: string; claim: string }>()
  const { account } = useMobileWallet()
  const insets = useSafeAreaInsets()
  const qc = useQueryClient()
  const send = useSendInstructions()
  const camera = useRef<CameraView>(null)
  const [permission, requestPermission] = useCameraPermissions()
  const [shot, setShot] = useState<{ uri: string; base64: string; takenAt: number; lat: number; lng: number; mocked: boolean } | null>(null)

  const code = useQuery({
    enabled: !!account,
    queryKey: ['photo-code', job, account?.address],
    queryFn: () => api.photoCode(job, account!.address),
    staleTime: Infinity,
  })

  const take = useMutation({
    mutationFn: async () => {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') throw new Error('Location permission is required for proof')
      const [pos, pic] = await Promise.all([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        camera.current!.takePictureAsync({ quality: 0.7, exif: false }),
      ])
      const small = await manipulateAsync(pic.uri, [{ resize: { width: 1280 } }], { compress: 0.7, format: SaveFormat.JPEG, base64: true })
      setShot({
        uri: small.uri,
        base64: small.base64!,
        takenAt: Date.now(),
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        mocked: pos.mocked ?? false,
      })
    },
  })

  const submit = useMutation({
    mutationFn: async () => {
      if (!shot || !account || !code.data) throw new Error('Take the photo first')
      const bytes = getBase64Encoder().encode(shot.base64)
      const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>)
      const hashHex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
      // Server checks the code, distance to the pin, mock-location flag and timestamp.
      const proof = await api.uploadProof({
        job,
        worker: account.address,
        identity: account.address,
        code: code.data.code,
        lat: shot.lat,
        lng: shot.lng,
        mocked: shot.mocked,
        takenAt: shot.takenAt,
        photoBase64: shot.base64,
      })
      if (proof.photoHash !== hashHex) throw new Error('Photo hash mismatch')
      return send(async (worker) => [
        getSubmitClaimInstruction({ worker, job: address(job), claim: address(claim), photoHash: hexToBytes(hashHex) }),
      ])
    },
    onSuccess: () => {
      void qc.invalidateQueries()
      router.back()
    },
  })

  if (!permission) return <View className="flex-1 bg-black" />
  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center gap-4 p-8 bg-[#050606]">
        <P>Groundwork needs the camera to take the proof photo. Gallery photos are not accepted.</P>
        <Button label="Allow camera" icon="camera" onPress={() => void requestPermission()} />
      </View>
    )
  }

  return (
    <View className="flex-1 bg-black">
      {shot ? (
        <Image source={{ uri: shot.uri }} className="flex-1" resizeMode="contain" />
      ) : (
        <CameraView ref={camera} style={{ flex: 1 }} facing="back" />
      )}
      <View className="absolute left-0 right-0 items-center" style={{ top: insets.top + 12 }}>
        <View className="bg-black/70 rounded-3xl px-6 py-3 items-center border border-emerald-400/40">
          <Text className="font-body text-white/70 text-xs">ONE-TIME CODE</Text>
          <Text className="text-white text-4xl font-title tracking-[8px]">{code.data?.code ?? '······'}</Text>
          <Text className="font-body text-white/70 text-xs">{new Date().toLocaleString()}</Text>
        </View>
      </View>
      <View className="absolute left-0 right-0 bottom-0 p-5 gap-3 bg-black/60" style={{ paddingBottom: insets.bottom + 16 }}>
        {shot?.mocked ? <Text className="font-body text-amber-400">Android reports a mock location; this proof will be refused.</Text> : null}
        <ErrorText error={code.error ?? take.error ?? submit.error} />
        {shot ? (
          <>
            <Button label="Submit proof and sign claim" icon="cloud-upload" busy={submit.isPending} onPress={() => submit.mutate()} />
            <Button label="Retake" icon="refresh" kind="secondary" disabled={submit.isPending} onPress={() => setShot(null)} />
          </>
        ) : (
          <Button label="Take photo" icon="camera" busy={take.isPending} disabled={!code.data} onPress={() => take.mutate()} />
        )}
      </View>
    </View>
  )
}
