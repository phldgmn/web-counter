<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '../lib/Icon.svelte'
  import { ICONS } from '../../../shared/icons'
  import { createAnimal, listAnimals, logout, patchAnimal, reorderAnimals, type Animal, type Profile } from '../lib/api'

  let { profile, onBack }: { profile: Profile; onBack: () => void } = $props()
  let animals = $state<Animal[]>([])
  let newIcon = $state('elch')
  let newName = $state('')

  const load = async () => (animals = await listAnimals(profile.id, new Date().toISOString()))
  onMount(load)

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= animals.length) return
    ;[animals[i], animals[j]] = [animals[j], animals[i]]
    await reorderAnimals(profile.id, animals.map((a) => a.id))
  }

  async function add(e: Event) {
    e.preventDefault()
    if (!newName.trim()) return
    await createAnimal(profile.id, newName.trim(), newIcon)
    newName = ''
    await load()
  }

  async function doLogout() {
    await logout()
    window.dispatchEvent(new Event('wt:unauthorized'))
  }
</script>

<header class="mb-4 flex items-center gap-3">
  <button class="btn" onclick={onBack}>← Back</button>
  <h1 class="text-2xl font-semibold">Animals · {profile.name}</h1>
</header>

<ul class="flex flex-col gap-3">
  {#each animals as a, i (a.id)}
    <li class="flex items-center gap-3 rounded-2xl bg-zinc-900 p-3 {a.archived ? 'opacity-50' : ''}">
      <Icon slug={a.icon} class="h-14 w-20" />
      <select class="inp w-44" bind:value={a.icon} onchange={() => patchAnimal(a.id, { icon: a.icon })} aria-label="Icon">
        {#each Object.entries(ICONS) as [slug, label]}<option value={slug}>{label}</option>{/each}
      </select>
      <input class="inp min-w-0 flex-1" bind:value={a.name} maxlength="40" onchange={() => patchAnimal(a.id, { name: a.name })} />
      <button class="btn px-4" onclick={() => move(i, -1)} aria-label="Move up">↑</button>
      <button class="btn px-4" onclick={() => move(i, 1)} aria-label="Move down">↓</button>
      <button class="btn w-28" onclick={async () => patchAnimal(a.id, { archived: !a.archived }).then(() => (a.archived = !a.archived))}>
        {a.archived ? 'Show' : 'Hide'}
      </button>
    </li>
  {/each}
</ul>

<form onsubmit={add} class="mt-6 flex gap-3">
  <Icon slug={newIcon} class="h-14 w-20 self-center" />
  <select class="inp w-44" bind:value={newIcon} aria-label="Icon">
    {#each Object.entries(ICONS) as [slug, label]}<option value={slug}>{label}</option>{/each}
  </select>
  <input class="inp min-w-0 flex-1" placeholder="New animal" maxlength="40" bind:value={newName} />
  <button class="btn btn-accent" type="submit">Add</button>
</form>

<button class="btn mt-10" onclick={doLogout}>Log out</button>
