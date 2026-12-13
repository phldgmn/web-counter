<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '../lib/Icon.svelte'
  import { deleteSighting, listSightings, type Profile, type Sighting } from '../lib/api'

  let { profile, onBack }: { profile: Profile; onBack: () => void } = $props()
  let rows = $state<Sighting[]>([])
  let more = $state(true)
  let armed = $state<string | null>(null)
  let armTimer: ReturnType<typeof setTimeout>
  let loaded = $state(false)

  type Group = { key: string; label: string; items: Sighting[]; counts: { icon: string; name: string; n: number }[] }
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  function groupByDay(list: Sighting[]): Group[] {
    const today = new Date()
    const yest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
    const m = new Map<string, Group>()
    for (const r of list) {
      const d = new Date(r.seenAt)
      const key = dayKey(d)
      let g = m.get(key)
      if (!g) {
        const label = key === dayKey(today) ? 'Heute' : key === dayKey(yest) ? 'Gestern'
          : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        g = { key, label, items: [], counts: [] }
        m.set(key, g)
      }
      g.items.push(r)
      const c = g.counts.find((c) => c.name === r.animalName && c.icon === r.icon)
      if (c) c.n++
      else g.counts.push({ icon: r.icon, name: r.animalName, n: 1 })
    }
    for (const g of m.values()) g.counts.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    return [...m.values()]
  }
  const groups = $derived(groupByDay(rows))

  async function load() {
    const page = await listSightings(profile.id, rows.at(-1)?.seenAt)
    rows.push(...page)
    more = page.length === 100
    loaded = true
  }
  onMount(load)

  async function del(id: string) {
    if (armed !== id) {
      armed = id
      clearTimeout(armTimer)
      armTimer = setTimeout(() => (armed = null), 3000)
      return
    }
    await deleteSighting(id)
    rows = rows.filter((r) => r.id !== id)
    armed = null
  }

  const osm = (r: Sighting) => `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=14/${r.lat}/${r.lon}`
</script>

<header class="mb-4 flex items-center gap-3">
  <button class="btn" onclick={onBack}>← Back</button>
  <h1 class="flex-1 text-2xl font-semibold">History · {profile.name}</h1>
  <a class="btn flex items-center" href="/api/profiles/{profile.id}/sightings.csv">Export CSV</a>
</header>

{#if loaded && rows.length === 0}<p class="text-zinc-500">Noch keine Sichtungen</p>{/if}
{#each groups as g (g.key)}
  <section class="mb-6">
    <h2 class="sticky top-0 z-10 bg-zinc-950 py-2 text-xl font-semibold">{g.label} · {g.items.length}</h2>
    <div class="mb-2 flex flex-wrap gap-2">
      {#each g.counts as c}
        <span class="flex items-center gap-2 rounded-xl bg-zinc-800 px-3 py-1"><Icon slug={c.icon} class="h-6 w-8" />{c.name} ×{c.n}</span>
      {/each}
    </div>
    <ul class="flex flex-col gap-2">
      {#each g.items as r (r.id)}
        <li class="flex items-center gap-4 rounded-2xl bg-zinc-900 p-3">
          <Icon slug={r.icon} class="h-10 w-14" />
          <span class="w-40">{r.animalName}</span>
          <span class="flex-1 text-zinc-400 tabular-nums">{new Date(r.seenAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
          {#if r.lat != null && r.lon != null}
            <a class="text-emerald-400 underline" href={osm(r)} target="_blank" rel="noopener">{r.lat.toFixed(4)}, {r.lon.toFixed(4)}</a>
          {/if}
          <button class="btn {armed === r.id ? 'bg-red-500' : ''}" onclick={() => del(r.id)}>{armed === r.id ? 'Sure?' : 'Delete'}</button>
        </li>
      {/each}
    </ul>
  </section>
{/each}
{#if more}<button class="btn mt-4" onclick={load}>Load more</button>{/if}
