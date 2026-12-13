<script lang="ts">
  import { onMount } from 'svelte'
  import { ApiError, listProfiles, login, type Profile } from './lib/api'
  import Login from './views/Login.svelte'
  import Profiles from './views/Profiles.svelte'
  import Counter from './views/Counter.svelte'
  import Settings from './views/Settings.svelte'
  import History from './views/History.svelte'
  import MapView from './views/Map.svelte'

  type View = 'loading' | 'login' | 'profiles' | 'counter' | 'settings' | 'history' | 'map'
  let view = $state<View>('loading')
  let profile = $state<Profile | null>(null)

  async function boot() {
    // Bookmark format: /#pin=123456&profile=Name (fragment never reaches server logs)
    const hash = new URLSearchParams(location.hash.slice(1))
    let list: Profile[]
    try {
      list = await listProfiles()
    } catch {
      // 401 already switched to the login view; a PIN from the URL gets one silent try
      const pin = hash.get('pin')
      if (!pin) return
      try {
        await login(pin)
        list = await listProfiles()
      } catch (e) {
        if (!(e instanceof ApiError)) console.warn(e)
        return
      }
    }
    const wanted = hash.get('profile')?.toLowerCase()
    const saved = Number(localStorage.getItem('wt:profile'))
    profile = list.find((p) => p.name.toLowerCase() === wanted) ?? list.find((p) => p.id === saved) ?? null
    view = profile ? 'counter' : 'profiles'
  }

  function select(p: Profile) {
    localStorage.setItem('wt:profile', String(p.id))
    const hash = new URLSearchParams(location.hash.slice(1))
    hash.set('profile', p.name)
    history.replaceState(null, '', '#' + hash)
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
  {:else if profile && view === 'map'}
    <MapView {profile} onBack={() => (view = 'counter')} />
  {/if}
</main>
