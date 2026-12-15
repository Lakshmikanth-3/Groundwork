import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { MAP_STYLE_URL } from '../lib/map-style'
import type { MapMarker } from './job-map'

// Browser preview of the native map, with the same map style.
const TONES = { good: '#D5E8E2', warn: '#E0A85A', bad: '#FF6A2B', me: '#FFFFFF' }

export function JobMap({
  markers,
  center,
  centerZoom = 15,
  onPressMarker,
  onLongPress,
}: {
  markers: MapMarker[]
  center: { lat: number; lng: number } | null
  centerZoom?: number
  onPressMarker?: (id: string) => void
  onLongPress?: (lat: number, lng: number) => void
  onLocated?: (lat: number, lng: number) => void
}) {
  const node = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const handlers = useRef({ onPressMarker, onLongPress })
  useEffect(() => {
    handlers.current = { onPressMarker, onLongPress }
  }, [onPressMarker, onLongPress])

  useEffect(() => {
    const m = new maplibregl.Map({
      container: node.current!,
      style: MAP_STYLE_URL,
      center: [20, 20],
      zoom: 1,
    })
    // Right-click stands in for the phone's long press.
    m.on('contextmenu', (e) => handlers.current.onLongPress?.(e.lngLat.lat, e.lngLat.lng))
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }))
    map.current = m
    return () => m.remove()
  }, [])

  const lat = center?.lat
  const lng = center?.lng
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) map.current?.jumpTo({ center: [lng, lat], zoom: centerZoom })
  }, [lat, lng, centerZoom])

  useEffect(() => {
    const added = markers.map((marker) => {
      const el = document.createElement('button')
      el.textContent = marker.label
      el.style.cssText = `background:${TONES[marker.tone ?? 'good']};color:#050606;border:2px solid #050606;border-radius:999px;padding:4px 10px;font-weight:700;cursor:pointer`
      el.onclick = () => handlers.current.onPressMarker?.(marker.id)
      return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([marker.lng, marker.lat]).addTo(map.current!)
    })
    return () => added.forEach((a) => a.remove())
  }, [markers])

  return (
    <View className="flex-1">
      <div ref={node} style={{ width: '100%', height: '100%', minHeight: 220 }} />
    </View>
  )
}
