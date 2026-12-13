// One-off: downloads CC0/PD PhyloPic silhouettes for the default animals into web/public/icons.
// Run: bun scripts/fetch-icons.ts   (re-run only when changing the species list)
import { mkdirSync, writeFileSync } from 'node:fs'

const API = 'https://api.phylopic.org'
// slug -> scientific name (PhyloPic taxon search)
export const SPECIES: Record<string, string> = {
  elch: 'Alces alces', reh: 'Capreolus capreolus', rothirsch: 'Cervus elaphus', damhirsch: 'Dama dama',
  rentier: 'Rangifer tarandus', hase: 'Lepus europaeus', fuchs: 'Vulpes vulpes', wildschwein: 'Sus scrofa',
  dachs: 'Meles meles', eichhoernchen: 'Sciurus vulgaris', igel: 'Erinaceus europaeus', biber: 'Castor fiber',
  otter: 'Lutra lutra', seehund: 'Phoca vitulina', wolf: 'Canis lupus', baer: 'Ursus arctos',
  luchs: 'Lynx lynx', vielfrass: 'Gulo gulo', hermelin: 'Mustela erminea', marderhund: 'Nyctereutes procyonoides',
  graureiher: 'Ardea cinerea', kranich: 'Grus grus', schwan: 'Cygnus olor', ente: 'Anas platyrhynchos',
  seeadler: 'Haliaeetus albicilla', greifvogel: 'Buteo buteo', kolkrabe: 'Corvus corax', eule: 'Strix',
  auerhuhn: 'Tetrao urogallus', specht: 'Dendrocopos major', taucher: 'Gavia', kreuzotter: 'Vipera berus',
  hecht: 'Esox lucius', barsch: 'Perca fluviatilis', forelle: 'Salmo trutta', lachs: 'Salmo salar',
  kuh: 'Bos primigenius', schaf: 'Ovis aries', pferd: 'Equus caballus',
}

const get = async (url: string) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r
}
const build = Number(new URL((await fetch(API, { redirect: 'manual' })).headers.get('location')!, API).searchParams.get('build'))
mkdirSync('web/public/icons', { recursive: true })
const credits: string[] = []

for (const [slug, name] of Object.entries(SPECIES)) {
  try {
    // CC0 / PDM only: no BY, NC or SA
    const q = `${API}/images?build=${build}&filter_name=${encodeURIComponent(name.toLowerCase())}&filter_license_by=false&filter_license_nc=false&filter_license_sa=false&page=0&embed_items=true`
    const items = ((await (await get(q)).json()) as any)._embedded.items as any[]
    if (!items.length) { console.warn('NONE ', slug, name); continue }
    const it = items[0]
    const svg = await (await get(it._links.vectorFile.href)).text()
    writeFileSync(`web/public/icons/${slug}.svg`, svg)
    credits.push(`${slug}\t${name}\t${it.uuid}\t${it._links.license.href}\t${it._links.contributor?.title ?? ''}`)
    console.log('ok   ', slug, name, it._links.license.href)
  } catch (e) {
    console.warn('FAIL ', slug, name, String(e))
  }
}
writeFileSync('web/public/icons/CREDITS.tsv', 'slug\tspecies\tphylopic_uuid\tlicense\tcontributor\n' + credits.join('\n') + '\n')
