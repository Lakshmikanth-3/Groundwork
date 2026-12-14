import * as Location from 'expo-location'

/** Where the user is, falling back to the last known fix when a fresh one is unavailable. */
export async function currentPosition() {
  try {
    return await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
  } catch (e) {
    const last = await Location.getLastKnownPositionAsync()
    if (last) return last
    throw e
  }
}
