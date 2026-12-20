<script lang="ts">
  import L from 'leaflet'
  import 'leaflet/dist/leaflet.css'
  import 'leaflet.markercluster'
  import 'leaflet.markercluster/dist/MarkerCluster.css'
  import { onMount } from 'svelte'
  import { listGeoSightings, type Profile, type Sighting } from '../lib/api'
  import { ICON_NAMES } from '../lib/iconList'

  let { profile, onBack }: { profile: Profile; onBack: () => void } = $props()
  let el: HTMLDivElement
  let map: L.Map
  let layer: L.MarkerClusterGroup
  let period = $state<'today' | 'week' | 'all'>('all')
  let msg = $state('')

  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  const since = () =>
    period === 'today' ? new Date(new Date().setHours(0, 0, 0, 0)).toISOString()
    : period === 'week' ? new Date(Date.now() - 7 * 864e5).toISOString()
    : undefined

  type Group = { first: Sighting; n: number; start: number; end: number }
  type CountMarker = L.Marker & { n: number }
  const MERGE_MS = 20_000

  // Same animal, consecutive sightings <= 20 s apart (chained) become one group at the first sighting's position.
  function merge(rows: Sighting[]): Group[] {
    const out: Group[] = []
    const open = new Map<number, Group>()
    for (const r of [...rows].sort((a, b) => a.seenAt.localeCompare(b.seenAt))) {
      const t = Date.parse(r.seenAt)
      const g = open.get(r.animalId)
      if (g && t - g.end <= MERGE_MS) {
        g.n++
        g.end = t
      } else {
        const ng = { first: r, n: 1, start: t, end: t }
        open.set(r.animalId, ng)
        out.push(ng)
      }
    }
    return out
  }
  const badge = (n: number) => (n > 1 ? `<span class="wt-badge">${n}</span>` : '')

  async function load() {
    let rows
    try {
      rows = await listGeoSightings(profile.id, since())
    } catch {
      msg = 'Karte konnte nicht geladen werden'
      return
    }
    layer.clearLayers()
    for (const { first: r, n, start, end } of merge(rows)) {
      const inner = r.icon in ICON_NAMES
        ? `<img src="/icons/${r.icon}.svg" alt="">`
        : `<span>${esc(r.animalName.slice(0, 2).toUpperCase())}</span>`
      const icon = L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: `<div class="wt-pin">${inner}${badge(n)}</div>` })
      const m = L.marker([r.lat!, r.lon!], { icon }) as CountMarker
      m.n = n
      const when = new Date(start).toLocaleString() + (end > start ? ` – ${new Date(end).toLocaleTimeString()}` : '')
      m.bindPopup(`<b>${esc(r.animalName)}${n > 1 ? ` ×${n}` : ''}</b><br>${when}`)
      layer.addLayer(m)
    }
    if (rows.length) {
      msg = ''
      map.fitBounds(L.latLngBounds(rows.map((r) => [r.lat!, r.lon!] as [number, number])), { padding: [40, 40], maxZoom: 13 })
    } else {
      msg = 'Keine Sichtungen mit Standort'
      map.setView([62.0, 15.0], 5)
    }
  }

  const pick = (p: typeof period) => {
    period = p
    load()
  }

  onMount(() => {
    map = L.map(el)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map)
    layer = L.markerClusterGroup({
      maxClusterRadius: 60,
      showCoverageOnHover: false,
      iconCreateFunction: (c) => {
        const total = c.getAllChildMarkers().reduce((s, m) => s + (m as CountMarker).n, 0)
        return L.divIcon({ className: '', iconSize: [48, 48], iconAnchor: [24, 24], html: `<div class="wt-cluster">${total}</div>` })
      },
    }).addTo(map)
    map.setView([62.0, 15.0], 5)
    load()
    return () => map.remove()
  })
</script>

<header class="mb-4 flex items-center gap-3">
  <button class="btn" onclick={onBack}>← Zurück</button>
  <h1 class="flex-1 text-2xl font-semibold">Karte · {profile.name}</h1>
  {#each [['today', 'Heute'], ['week', '7 Tage'], ['all', 'Alle']] as [k, l]}
    <button class="btn {period === k ? 'btn-accent' : ''}" onclick={() => pick(k as typeof period)}>{l}</button>
  {/each}
</header>

<div class="relative">
  <div bind:this={el} class="h-[calc(100vh-7rem)] w-full overflow-hidden rounded-2xl"></div>
  {#if msg}
    <div class="pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center text-zinc-400">{msg}</div>
  {/if}
</div>
