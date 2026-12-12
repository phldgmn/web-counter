<script lang="ts">
  import { onMount } from 'svelte'
  import { ApiError, createProfile, listProfiles, type Profile } from '../lib/api'
  let { onSelect }: { onSelect: (p: Profile) => void } = $props()
  let list = $state<Profile[]>([])
  let name = $state('')
  let error = $state('')

  onMount(async () => (list = await listProfiles()))

  async function create(e: Event) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      onSelect(await createProfile(name.trim()))
    } catch (err) {
      error = err instanceof ApiError && err.status === 409 ? 'Name already taken' : 'Could not create profile'
    }
  }
</script>

<h1 class="mb-4 text-2xl font-semibold">Who is counting?</h1>
<div class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
  {#each list as p (p.id)}
    <button class="btn min-h-24 text-2xl" onclick={() => onSelect(p)}>{p.name}</button>
  {/each}
</div>
<form onsubmit={create} class="mt-8 flex gap-3">
  <input class="inp flex-1" placeholder="New profile" maxlength="40" bind:value={name} />
  <button class="btn btn-accent" type="submit">Create</button>
</form>
{#if error}<p class="mt-2 text-red-400">{error}</p>{/if}
