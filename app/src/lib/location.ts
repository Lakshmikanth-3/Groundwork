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
