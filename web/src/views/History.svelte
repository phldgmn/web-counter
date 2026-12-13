<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '../lib/Icon.svelte'
  import { deleteSighting, listSightings, type Profile, type Sighting } from '../lib/api'

  let { profile, onBack }: { profile: Profile; onBack: () => void } = $props()
  let rows = $state<Sighting[]>([])
  let more = $state(true)
  let armed = $state<string | null>(null)
  let armTimer: ReturnType<typeof setTimeout>

  async function load() {
    const page = await listSightings(profile.id, rows.at(-1)?.seenAt)
    rows.push(...page)
    more = page.length === 100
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

<ul class="flex flex-col gap-2">
  {#each rows as r (r.id)}
    <li class="flex items-center gap-4 rounded-2xl bg-zinc-900 p-3">
      <Icon slug={r.icon} class="h-10 w-14" />
      <span class="w-40">{r.animalName}</span>
      <span class="flex-1 text-zinc-400 tabular-nums">{new Date(r.seenAt).toLocaleString()}</span>
      {#if r.lat != null && r.lon != null}
        <a class="text-emerald-400 underline" href={osm(r)} target="_blank" rel="noopener">{r.lat.toFixed(4)}, {r.lon.toFixed(4)}</a>
      {/if}
      <button class="btn {armed === r.id ? 'bg-red-500' : ''}" onclick={() => del(r.id)}>{armed === r.id ? 'Sure?' : 'Delete'}</button>
    </li>
  {/each}
</ul>
{#if more}<button class="btn mt-4" onclick={load}>Load more</button>{/if}
