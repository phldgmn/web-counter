<script lang="ts">
  import { ApiError, login } from '../lib/api'
  let { onDone }: { onDone: () => void } = $props()
  let pin = $state('')
  let error = $state('')

  async function submit(e: Event) {
    e.preventDefault()
    error = ''
    try {
      await login(pin)
      onDone()
    } catch (err) {
      error = err instanceof ApiError && err.status === 429 ? 'Too many attempts, wait a minute' : 'Wrong PIN'
    }
  }
</script>

<form onsubmit={submit} class="mx-auto mt-24 flex max-w-md flex-col gap-4 rounded-2xl bg-zinc-900 p-8">
  <h1 class="text-2xl font-semibold">🦌 Wildlife Track</h1>
  <input class="inp text-center text-3xl tracking-widest" type="password" inputmode="numeric" autocomplete="current-password" placeholder="PIN" bind:value={pin} />
  {#if error}<p class="text-red-400">{error}</p>{/if}
  <button class="btn btn-accent" type="submit">Unlock</button>
</form>
