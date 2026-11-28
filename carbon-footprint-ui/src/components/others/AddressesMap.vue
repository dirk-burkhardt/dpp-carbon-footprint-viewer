<template>
  <!-- isolate: Leaflet uses z-index up to 1000, which must not cover the header -->
  <div class="relative isolate">
    <div ref="mapContainer" class="h-full w-full rounded-lg overflow-hidden shadow-xl" :class="{ 'map-dark': darkMode }"></div>
    <div v-if="located === 0 && done" class="absolute bottom-2 left-2 z-[1000] rounded-sm bg-base-100/80 px-2 py-1 text-sm">
      The addresses could not be located
    </div>
  </div>
</template>

<script setup lang="ts">
/** Map with a marker for every address of a submodel; coordinates from the file or from the address search */
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { inject, onBeforeUnmount, onMounted, type Ref, ref, watch } from 'vue'
import { darkModeKey } from '@/lib/injectionKeys'
import apiConfig from '@/lib/apiConfig'
import { geocode, type LatLng } from '@/lib/geo/geocoding'
import type { FoundAddress } from '@/lib/api/details'

const props = defineProps<{ addresses: FoundAddress[] }>()

const icon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
})

const mapContainer = ref<HTMLDivElement>()
const darkMode = inject<Ref<boolean>>(darkModeKey, ref(false))
const located = ref(0)
const done = ref(false)

let map: L.Map | undefined
let markers: L.LayerGroup | undefined
let resizeObserver: ResizeObserver | undefined
let run = 0

async function place() {
  const current = ++run
  markers?.clearLayers()
  located.value = 0
  done.value = false
  const positions: LatLng[] = []
  for (const address of props.addresses) {
    const position = address.position ?? (await geocode(address.query))
    if (current !== run || !map || !markers) return
    if (!position) continue
    positions.push(position)
    located.value++
    L.marker(position, { icon, keyboard: false, title: address.label })
      .bindPopup(`<strong>${escapeHtml(address.label)}</strong><br>${escapeHtml(address.text)}`)
      .addTo(markers)
    map.fitBounds(L.latLngBounds(positions), { maxZoom: 14, padding: [30, 30] })
  }
  done.value = true
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

onMounted(() => {
  if (!mapContainer.value) return
  map = L.map(mapContainer.value, { center: [47.636, 9.389], zoom: 4, scrollWheelZoom: false })
  L.tileLayer(apiConfig.mapTileUrl, { maxZoom: 19, attribution: apiConfig.mapAttribution }).addTo(map)
  markers = L.layerGroup().addTo(map)
  resizeObserver = new ResizeObserver(() => map?.invalidateSize())
  resizeObserver.observe(mapContainer.value)
  void place()
})

watch(() => props.addresses, () => void place())

onBeforeUnmount(() => {
  run++
  resizeObserver?.disconnect()
  map?.remove()
  map = undefined
})
</script>

<style scoped>
/* OpenStreetMap offers no dark tiles; in dark mode they are darkened with a filter */
.map-dark :deep(.leaflet-tile-pane) {
  filter: invert(1) hue-rotate(180deg) brightness(0.95) contrast(0.9);
}
.map-dark :deep(.leaflet-control-attribution) {
  background: rgb(0 0 0 / 0.6);
  color: #ddd;
}
.map-dark :deep(.leaflet-control-attribution a) {
  color: #9cf;
}
</style>
