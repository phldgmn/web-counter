<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '../lib/Icon.svelte'
  import { listAnimals, type Animal, type Profile } from '../lib/api'
  import { currentFix, geo } from '../lib/geo.svelte'
  import { enqueue, outbox, pendingDelta } from '../lib/queue.svelte'

  let { profile, onNav }: { profile: Profile; onNav: (v: 'profiles' | 'settings' | 'history' | 'map') => void } = $props()

  let animals = $state<Animal[]>([])
  let flash = $state<number | null>(null)
  let last = $state<{ id: string; animal: Animal } | null>(null)
  let toastTimer: ReturnType<typeof setTimeout>
  let day = new Date().toDateString()
  let now = $state(Date.now())

  const startOfDay = () => new Date(new Date().setHours(0, 0, 0, 0)).toISOString()
  const refetch = async () => {
    try {
      animals = await listAnimals(profile.id, startOfDay())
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

  function tap(a: Animal) {
    const fix = currentFix()
    const id = crypto.randomUUID()
    enqueue({ kind: 'add', s: { id, animalId: a.id, seenAt: new Date().toISOString(), ...fix } })
    flash = a.id
    setTimeout(() => (flash = null), 250)
    last = { id, animal: a }
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (last = null), 6000)
  }

  function undo() {
    if (!last) return
    enqueue({ kind: 'del', id: last.id, animalId: last.animal.id })
    last = null
  }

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
  {#each animals.filter((a) => !a.archived) as a (a.id)}
    {@const d = pendingDelta(a.id)}
    <button
      class="flex min-h-[180px] touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl select-none transition active:scale-95 {flash === a.id ? 'bg-emerald-400 text-zinc-950' : 'bg-zinc-900'}"
      onclick={() => tap(a)}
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
    <span class="flex items-center gap-3"><Icon slug={last.animal.icon} class="h-8 w-12" />{last.animal.name} +1</span>
    <button class="btn btn-accent" onclick={undo}>Undo</button>
  </div>
{/if}
