import { Camera, Map, Marker, type StyleSpecification } from '@maplibre/maplibre-react-native'
import { Pressable, Text, View } from 'react-native'

// OpenStreetMap raster tiles through MapLibre: a native map with no API key.
const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
      maxzoom: 19,
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
}

export type MapMarker = { id: string; lat: number; lng: number; label: string; tone?: 'good' | 'warn' | 'bad' | 'me' }

export function JobMap({
  markers,
  center,
  onPressMarker,
  onLongPress,
}: {
  markers: MapMarker[]
  center: { lat: number; lng: number } | null
  onPressMarker?: (id: string) => void
  onLongPress?: (lat: number, lng: number) => void
}) {
  return (
    <View className="flex-1">
      <Map
        style={{ flex: 1 }}
        mapStyle={OSM_STYLE}
        onLongPress={(e) => {
          const [lng, lat] = e.nativeEvent.lngLat
          onLongPress?.(lat, lng)
        }}
      >
        {center ? <Camera center={[center.lng, center.lat]} zoom={15} /> : null}
        {markers.map((m) => (
          <Marker key={m.id} id={m.id} lngLat={[m.lng, m.lat]} anchor="bottom">
            <Pressable onPress={() => onPressMarker?.(m.id)}>
              <View
                className={`px-2.5 py-1 rounded-full border-2 border-white ${
                  m.tone === 'me'
                    ? 'bg-sky-500'
                    : m.tone === 'bad'
                      ? 'bg-rose-600'
                      : m.tone === 'warn'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                }`}
              >
                <Text className={`font-title text-xs ${m.tone === 'bad' ? 'text-white' : 'text-black'}`}>{m.label}</Text>
              </View>
            </Pressable>
          </Marker>
        ))}
      </Map>
      <Text className="font-body absolute bottom-1 right-2 text-[10px] text-slate-600 bg-white/70 px-1">© OpenStreetMap contributors</Text>
    </View>
  )
}
