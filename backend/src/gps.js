// Checks a burst of GPS readings taken with the proof photo. Pure, so it is tested in test/gps.test.js.
// This makes faking harder, not impossible: a rooted phone can still lie about every value.

export const GPS = {
  minReadings: 3,
  maxAccuracyM: 100,
  maxAgeSecs: 60, // each reading must be from around the moment of the photo
  maxSpeedMps: 70, // between readings of one proof; faster means the location jumped
  maxTravelMps: 300, // between two jobs; faster than an airliner
}

export const distanceM = (a, b) => {
  const R = 6_371_000
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

/**
 * @param readings [{ lat, lng, accuracy, mocked, at }], at in ms
 * @param pin      { lat, lng, radiusM }
 * @param last     the worker's previous proof { lat, lng, at }, if any
 * @returns { errors, warnings, lat, lng, distanceM, accuracyM, readings }
 */
export function checkGps(readings, pin, takenAt, last = null) {
  const list = (Array.isArray(readings) ? readings.slice(0, 20) : []).map((r) => ({
    lat: Number(r?.lat ?? NaN),
    lng: Number(r?.lng ?? NaN),
    accuracy: Number(r?.accuracy ?? NaN),
    mocked: r?.mocked === true,
    at: Number(r?.at ?? NaN),
  }))
  const errors = []
  const warnings = []
  const valid = (r) => Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180 && r.accuracy >= 0 && Number.isFinite(r.at)
  if (list.length < GPS.minReadings || !list.every(valid)) return { errors: ['Not enough GPS readings. Update the app and try again'], warnings }

  const accuracyM = Math.round(median(list.map((r) => r.accuracy)))
  if (list.some((r) => r.mocked)) errors.push('A fake-location app is active. Turn it off and try again')
  if (accuracyM > GPS.maxAccuracyM) errors.push(`GPS is only accurate to ${accuracyM} m. Move into the open and try again`)
  if (list.some((r) => Math.abs(r.at - takenAt) > GPS.maxAgeSecs * 1000)) errors.push('The GPS readings are not from the time of the photo')
  for (let i = 1; i < list.length; i++) {
    const secs = (list[i].at - list[i - 1].at) / 1000
    if (secs <= 0) {
      errors.push('The GPS readings are out of order')
      break
    }
    // Allow for the error of both readings before calling it a jump.
    const moved = distanceM(list[i - 1], list[i]) - list[i - 1].accuracy - list[i].accuracy
    if (moved / secs > GPS.maxSpeedMps) {
      errors.push('The location jumped while taking the photo')
      break
    }
  }

  const lat = median(list.map((r) => r.lat))
  const lng = median(list.map((r) => r.lng))
  const dist = distanceM({ lat, lng }, pin)
  if (!(dist <= pin.radiusM)) errors.push(`Taken ${Math.round(dist)} m from the pin (allowed ${pin.radiusM} m)`)
  if (last) {
    const secs = Math.max(1, (takenAt - last.at) / 1000)
    if (distanceM(last, { lat, lng }) / secs > GPS.maxTravelMps) errors.push('This is too far from your last proof to have travelled in that time')
  }
  if (list.every((r) => r.lat === list[0].lat && r.lng === list[0].lng)) {
    warnings.push('GPS did not move at all between readings, as on an emulator. Check the photo closely')
  }
  return { errors, warnings, lat, lng, distanceM: Math.round(dist), accuracyM, readings: list.length }
}
