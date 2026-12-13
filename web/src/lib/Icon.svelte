<script lang="ts">
  // Bundled PhyloPic silhouettes (CC0/PD): works on the Tesla browser, which lacks emoji fonts.
  let { slug, dark = false, class: cls = '' }: { slug: string; dark?: boolean; class?: string } = $props()
  let broken = $state(false)
</script>

{#if broken}
  <span class="inline-flex items-center justify-center font-bold {cls}">{slug.slice(0, 2).toUpperCase()}</span>
{:else}
  <img src="/icons/{slug}.svg" alt="" class="object-contain {dark ? '' : 'invert'} {cls}" draggable="false" onerror={() => (broken = true)} />
{/if}
