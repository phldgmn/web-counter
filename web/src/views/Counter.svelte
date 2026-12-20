<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '../lib/Icon.svelte'
  import { listAnimals, type Animal, type Profile } from '../lib/api'
  import { currentFix, geo } from '../lib/geo.svelte'
  import { enqueue, outbox, pendingDelta } from '../lib/queue.svelte'

  let { profile, onNav }: { profile: Profile; onNav: (v: 'profiles' | 'settings' | 'history' | 'map') => void } = $props()

  let animals = $state<Animal[]>([])
  let flash = $state<number | null>(null)
  let last = $state<{ ids: string[]; animal: Animal } | null>(null)
  // Display order is fixed when the page opens (total desc, then settings order); live re-sorting would move buttons under a tapping finger.
  let order = $state<number[]>([])
  let bulk = $state<{ animal: Animal; n: string } | null>(null)
  let flashSeq = 0
  let toastTimer: ReturnType<typeof setTimeout>
  let day = new Date().toDateString()
  let now = $state(Date.now())

  const startOfDay = () => new Date(new Date().setHours(0, 0, 0, 0)).toISOString()
  const refetch = async () => {
    try {
      animals = await listAnimals(profile.id, startOfDay())
      const known = new Set(animals.map((a) => a.id))
      const kept = order.filter((id) => known.has(id))
      const fresh = animals.filter((a) => !kept.includes(a.id))
      // first load: sort by total (incl. unsynced taps); stable sort keeps the settings order for ties
      if (!order.length) fresh.sort((a, b) => b.total + pendingDelta(b.id) - (a.total + pendingDelta(a.id)))
      order = [...kept, ...fresh.map((a) => a.id)]
    } catch {
      /* offline: keep what we have */
    }
  }

  onMount(() => {
    void refetch()
    const tick = setInterval(() => {
      now = Date.now()
      if (new Date().toDateString() !== day) {
        day = new Date().toDateString()
        void refetch()
      }
    }, 15000)
    window.addEventListener('wt:synced', refetch)
    return () => {
      clearInterval(tick)
      window.removeEventListener('wt:synced', refetch)
    }
  })

  const shown = $derived.by(() => {
    const byId = new Map(animals.map((a) => [a.id, a]))
    return order.flatMap((id) => {
      const a = byId.get(id)
      return a && !a.archived ? [a] : []
    })
  })

  function add(a: Animal, n: number) {
    const fix = currentFix()
    const seenAt = new Date().toISOString()
    const ids: string[] = []
    for (let i = 0; i < n; i++) {
      const id = crypto.randomUUID()
      ids.push(id)
      enqueue({ kind: 'add', s: { id, animalId: a.id, seenAt, ...fix } })
    }
    flash = a.id
    const f = ++flashSeq
    setTimeout(() => f === flashSeq && (flash = null), 250)
    last = { ids, animal: a }
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (last = null), 6000)
  }

  function undo() {
    if (!last) return
    for (const id of last.ids) enqueue({ kind: 'del', id, animalId: last.animal.id })
    last = null
  }

  // Long press (500 ms, no scroll/move) opens the bulk dialog; the click that follows the release is swallowed.
  let pressTimer: ReturnType<typeof setTimeout> | undefined
  let longFired = false
  let pressAt = { x: 0, y: 0 }
  function pressStart(e: PointerEvent, a: Animal) {
    longFired = false
    pressAt = { x: e.clientX, y: e.clientY }
    clearTimeout(pressTimer)
    pressTimer = setTimeout(() => {
      longFired = true
      bulk = { animal: a, n: '' }
    }, 500)
  }
  const pressMove = (e: PointerEvent) => Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 10 && clearTimeout(pressTimer)
  const pressEnd = () => clearTimeout(pressTimer)
  function click(a: Animal) {
    if (longFired) longFired = false
    else add(a, 1)
  }

  // shortcut: bulk adds post one request per sighting; fine up to MAX, add a batch endpoint if larger counts are needed
  const MAX = 200
  const bulkN = $derived(Math.floor(Number(bulk?.n)))
  const bulkOk = $derived(bulkN >= 1 && bulkN <= MAX)
  function submitBulk(e: Event) {
    e.preventDefault()
    if (!bulk || !bulkOk) return
    add(bulk.animal, bulkN)
    bulk = null
  }
  const focus = (el: HTMLInputElement) => el.focus()

  const fresh = $derived(geo.status === 'ok' && now - geo.at <= 120000)
</script>

<header class="mb-4 flex flex-wrap items-center gap-3">
  <button class="btn text-xl" onclick={() => onNav('profiles')}>{profile.name} ▾</button>
  <span class="flex-1"></span>
  <span class={fresh ? 'text-emerald-400' : 'text-zinc-500'}>{fresh ? '📍 GPS' : '📍 off'}</span>
  <span class={outbox.length ? 'text-amber-400' : 'text-emerald-400'}>{outbox.length ? `${outbox.length} pending` : '✓'}</span>
  <button class="btn" onclick={() => onNav('map')}>Karte</button>
  <button class="btn" onclick={() => onNav('history')}>History</button>
  <button class="btn" onclick={() => onNav('settings')}>Settings</button>
</header>

<div class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
  {#each shown as a (a.id)}
    {@const d = pendingDelta(a.id)}
    <button
      class="flex min-h-[180px] touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl select-none transition active:scale-95 {flash === a.id ? 'bg-emerald-400 text-zinc-950' : 'bg-zinc-900'}"
      onclick={() => click(a)}
      onpointerdown={(e) => pressStart(e, a)}
      onpointermove={pressMove}
      onpointerup={pressEnd}
      onpointerleave={pressEnd}
      onpointercancel={pressEnd}
      oncontextmenu={(e) => e.preventDefault()}
    >
      <Icon slug={a.icon} dark={flash === a.id} class="mt-3 h-20 w-32" />
      <span class="text-xl">{a.name}</span>
      <span class="text-5xl font-bold tabular-nums">{a.today + d}</span>
      <span class="text-sm text-zinc-500 tabular-nums">total {a.total + d}</span>
    </button>
  {/each}
</div>

{#if last}
  <div class="fixed bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-4 rounded-2xl bg-zinc-800 py-2 pr-2 pl-6 shadow-xl">
    <span class="flex items-center gap-3"><Icon slug={last.animal.icon} class="h-8 w-12" />{last.animal.name} +{last.ids.length}</span>
    <button class="btn btn-accent" onclick={undo}>Undo</button>
  </div>
{/if}

{#if bulk}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 p-4" role="dialog" aria-modal="true">
    <form onsubmit={submitBulk} class="flex flex-col gap-4 rounded-2xl bg-zinc-900 p-6 shadow-xl">
      <div class="flex items-center gap-3 text-xl"><Icon slug={bulk.animal.icon} class="h-12 w-16" />{bulk.animal.name}</div>
      <input class="inp text-3xl tabular-nums" type="number" inputmode="numeric" min="1" max={MAX} step="1" placeholder="Anzahl" bind:value={bulk.n} use:focus />
      <div class="flex gap-3">
        <button type="button" class="btn flex-1" onclick={() => (bulk = null)}>Abbrechen</button>
        <button type="submit" class="btn btn-accent flex-1 disabled:opacity-40" disabled={!bulkOk}>Hinzufügen</button>
      </div>
    </form>
  </div>
{/if}
