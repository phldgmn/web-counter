<script lang="ts">
  import Icon from './Icon.svelte'
  import { ICON_LIST, ICON_NAMES } from './iconList'

  let { value, onChange }: { value: string; onChange: (slug: string) => void } = $props()
  let open = $state(false)
  let q = $state('')

  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const hits = $derived(q.trim() ? ICON_LIST.filter((i) => norm(`${i.name} ${i.group} ${i.slug}`).includes(norm(q.trim()))) : ICON_LIST)
  const groups = $derived([...new Set(hits.map((i) => i.group))].map((g) => ({ g, items: hits.filter((i) => i.group === g) })))

  function pick(slug: string) {
    open = false
    q = ''
    onChange(slug)
  }
  const focus = (el: HTMLInputElement) => el.focus()
</script>

<button type="button" class="inp flex w-44 items-center gap-2 text-left" onclick={() => (open = true)} aria-label="Icon wählen">
  <span class="min-w-0 flex-1 truncate">{ICON_NAMES[value] ?? value}</span>
  <span class="text-zinc-400">▾</span>
</button>

{#if open}
  <div class="fixed inset-0 z-[2000] flex flex-col bg-zinc-950/95 p-4" role="dialog" aria-modal="true">
    <div class="mb-3 flex gap-3">
      <input class="inp min-w-0 flex-1" placeholder="Icon suchen…" bind:value={q} use:focus />
      <button type="button" class="btn" onclick={() => (open = false)}>Schließen</button>
    </div>
    <div class="flex-1 overflow-y-auto">
      {#each groups as { g, items } (g)}
        <h3 class="sticky top-0 bg-zinc-950 py-1 text-sm font-semibold text-zinc-400">{g}</h3>
        <div class="mb-4 grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2">
          {#each items as i (i.slug)}
            <button type="button" class="flex flex-col items-center gap-1 rounded-xl p-2 {i.slug === value ? 'bg-emerald-400 text-zinc-950' : 'bg-zinc-800'}" onclick={() => pick(i.slug)}>
              <Icon slug={i.slug} dark={i.slug === value} class="h-14 w-20" />
              <span class="text-sm">{i.name}</span>
            </button>
          {/each}
        </div>
      {:else}
        <p class="text-zinc-500">Nichts gefunden</p>
      {/each}
    </div>
  </div>
{/if}
