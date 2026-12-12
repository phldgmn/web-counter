<script lang="ts">
  import { onMount } from 'svelte'
  import { listProfiles, type Profile } from './lib/api'
  import Login from './views/Login.svelte'
  import Profiles from './views/Profiles.svelte'
  import Counter from './views/Counter.svelte'
  import Settings from './views/Settings.svelte'
  import History from './views/History.svelte'

  type View = 'loading' | 'login' | 'profiles' | 'counter' | 'settings' | 'history'
  let view = $state<View>('loading')
  let profile = $state<Profile | null>(null)

  async function boot() {
    try {
      const list = await listProfiles()
      const saved = Number(localStorage.getItem('wt:profile'))
      profile = list.find((p) => p.id === saved) ?? null
      view = profile ? 'counter' : 'profiles'
    } catch {
      /* 401 handled by wt:unauthorized; other errors leave the loading screen */
    }
  }

  function select(p: Profile) {
    localStorage.setItem('wt:profile', String(p.id))
    profile = p
    view = 'counter'
  }

  onMount(() => {
    const onUnauth = () => (view = 'login')
    window.addEventListener('wt:unauthorized', onUnauth)
    void boot()
    return () => window.removeEventListener('wt:unauthorized', onUnauth)
  })
</script>

<main class="mx-auto min-h-screen max-w-6xl p-4">
  {#if view === 'loading'}
    <p class="p-8 text-zinc-500">Loading…</p>
  {:else if view === 'login'}
    <Login onDone={boot} />
  {:else if view === 'profiles'}
    <Profiles onSelect={select} />
  {:else if profile && view === 'counter'}
    <Counter {profile} onNav={(v) => (view = v)} />
  {:else if profile && view === 'settings'}
    <Settings {profile} onBack={() => (view = 'counter')} />
  {:else if profile && view === 'history'}
    <History {profile} onBack={() => (view = 'counter')} />
  {/if}
</main>
