import { Camera, type CameraRef, Map, Marker } from '@maplibre/maplibre-react-native'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { currentPosition } from '../lib/location'
import { MAP_ATTRIBUTION, MAP_STYLE_URL } from '../lib/map-style'
import { Icon, type IconName } from './ui'

export type MapMarker = { id: string; lat: number; lng: number; label: string; tone?: 'good' | 'warn' | 'bad' | 'me' }

const STREET_ZOOM = 16

export function JobMap({
  markers,
  center,
  centerZoom = STREET_ZOOM,
  onPressMarker,
  onLongPress,
  onLocated,
}: {
  markers: MapMarker[]
  center: { lat: number; lng: number } | null
  /** Zoom used when the map moves to `center`: street level unless told otherwise. */
  centerZoom?: number
  onPressMarker?: (id: string) => void
  onLongPress?: (lat: number, lng: number) => void
  /** The "my location" button found the user. */
  onLocated?: (lat: number, lng: number) => void
}) {
  const camera = useRef<CameraRef>(null)
  const zoom = useRef(center ? centerZoom : 1)
  const [ready, setReady] = useState(false)
  const [tilted, setTilted] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locateFailed, setLocateFailed] = useState(false)

  const lat = center?.lat
  const lng = center?.lng
  // Move only when the centre itself changes, so the user's own panning and zooming is kept.
  useEffect(() => {
    if (!ready || lat === undefined || lng === undefined) return
    zoom.current = centerZoom
    camera.current?.flyTo({ center: [lng, lat], zoom: centerZoom, duration: 900 })
  }, [ready, lat, lng, centerZoom])

  useEffect(() => {
    if (!locateFailed) return
    const timer = setTimeout(() => setLocateFailed(false), 4000)
    return () => clearTimeout(timer)
  }, [locateFailed])

  const zoomBy = (step: number) => {
    zoom.current = Math.max(1, Math.min(20, zoom.current + step))
    camera.current?.zoomTo(zoom.current, { duration: 250 })
  }

  const tilt = () => {
    const next = !tilted
    setTilted(next)
    void camera.current?.setStop({ pitch: next ? 55 : 0, zoom: zoom.current, duration: 500, easing: 'ease' })
  }

  const locate = async () => {
    setLocating(true)
    setLocateFailed(false)
    try {
      const { coords } = await currentPosition()
      zoom.current = Math.max(zoom.current, STREET_ZOOM)
      camera.current?.flyTo({ center: [coords.longitude, coords.latitude], zoom: zoom.current, duration: 900 })
      onLocated?.(coords.latitude, coords.longitude)
    } catch {
      setLocateFailed(true)
    } finally {
      setLocating(false)
    }
  }

  return (
    // Clipped, so pins outside the visible area are not drawn over the rest of the screen.
    <View className="flex-1 overflow-hidden">
      <Map
        style={{ flex: 1 }}
        mapStyle={MAP_STYLE_URL}
        logo={false}
        attribution={false}
        compassPosition={{ top: 12, left: 12 }}
        onDidFinishLoadingMap={() => setReady(true)}
        onRegionDidChange={(e) => {
          zoom.current = e.nativeEvent.zoom
        }}
        onLongPress={(e) => {
          const [pressLng, pressLat] = e.nativeEvent.lngLat
          onLongPress?.(pressLat, pressLng)
        }}
      >
        <Camera ref={camera} initialViewState={center ? { center: [center.lng, center.lat], zoom: centerZoom } : { center: [20, 20], zoom: 1 }} />
        {markers.map((m) =>
          m.tone === 'me' ? (
            <Marker key={m.id} id={m.id} lngLat={[m.lng, m.lat]} anchor="center">
              <View className="w-5 h-5 rounded-full border-[3px] border-white bg-[#1A73E8]" accessibilityLabel="You are here" />
            </Marker>
          ) : (
            <Marker key={m.id} id={m.id} lngLat={[m.lng, m.lat]} anchor="bottom">
              <Pressable onPress={() => onPressMarker?.(m.id)} className="items-center">
                <View
                  className={`px-2.5 py-1 rounded-full border-2 border-black ${
                    m.tone === 'bad' ? 'bg-rose-600' : m.tone === 'warn' ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                >
                  <Text className={`font-title text-xs ${m.tone === 'bad' ? 'text-white' : 'text-black'}`}>{m.label}</Text>
                </View>
                <View className="w-0.5 h-2.5 bg-black" />
              </Pressable>
            </Marker>
          ),
        )}
      </Map>

      <View className="absolute top-3 right-3 gap-2">
        <MapButton icon="add" label="Zoom in" onPress={() => zoomBy(1)} />
        <MapButton icon="remove" label="Zoom out" onPress={() => zoomBy(-1)} />
        <MapButton icon={tilted ? 'map-outline' : 'cube-outline'} label={tilted ? 'Flat view' : '3D view'} onPress={tilt} />
        <MapButton icon="locate" label="My location" busy={locating} onPress={() => void locate()} />
      </View>
      {locateFailed ? (
        <Text className="font-body absolute top-3 left-14 right-16 text-xs text-black bg-white/90 rounded-lg px-2 py-1">
          Location not found. Check that location is turned on.
        </Text>
      ) : null}
      <Text className="font-body absolute bottom-1 right-2 text-[10px] text-slate-600 bg-white/70 px-1">{MAP_ATTRIBUTION}</Text>
    </View>
  )
}

function MapButton({ icon, label, onPress, busy }: { icon: IconName; label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      className="w-11 h-11 rounded-full bg-white items-center justify-center active:opacity-70"
      style={{ elevation: 4 }}
    >
      {busy ? <ActivityIndicator size="small" color="#1A73E8" /> : <Icon name={icon} size={20} color="#3C4043" />}
    </Pressable>
  )
}
