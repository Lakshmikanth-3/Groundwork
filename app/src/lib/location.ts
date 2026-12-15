import * as Location from 'expo-location'

const FIX_TIMEOUT_MS = 12_000

/** Where the user is, falling back to the last known fix when a fresh one is unavailable or slow. */
export async function currentPosition() {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    // Without a limit this can wait forever indoors, or on an emulator with no GPS.
    return await Promise.race([
      // High turns the GPS on. Balanced can rely on Wi-Fi and cell data alone, which emulators lack.
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Could not find your location')), FIX_TIMEOUT_MS)
      }),
    ])
  } catch (e) {
    const last = await Location.getLastKnownPositionAsync()
    if (last) return last
    throw e
  } finally {
    clearTimeout(timer)
  }
}

export type GpsReading = { lat: number; lng: number; accuracy: number | null; mocked: boolean; at: number }

const READINGS = 5
const MIN_READINGS = 3
const READINGS_TIMEOUT_MS = 15_000

/** Several live GPS readings in a row. The server checks that they agree, so one spoofed point is not enough. */
export async function gpsReadings(): Promise<GpsReading[]> {
  const out: GpsReading[] = []
  let watch: Location.LocationSubscription | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(resolve, READINGS_TIMEOUT_MS)
      Location.watchPositionAsync({ accuracy: Location.Accuracy.Highest, timeInterval: 1000, distanceInterval: 0 }, (p) => {
        if (out.length && p.timestamp <= out[out.length - 1].at) return // repeated fix
        out.push({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, mocked: p.mocked ?? false, at: p.timestamp })
        if (out.length >= READINGS) resolve()
      }).then((w) => (watch = w), reject)
    })
  } finally {
    clearTimeout(timer)
    watch?.remove()
  }
  if (out.length < MIN_READINGS) throw new Error('The GPS signal is too weak for proof. Move into the open and try again.')
  return out
}
