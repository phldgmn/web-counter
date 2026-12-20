// Downloads CC0/PD PhyloPic silhouettes into web/public/icons (skips files that exist) and writes
// shared/extra-icons.ts for the optional (non-default) icons that were found.
// Run: bun scripts/fetch-icons.ts   (re-run only when changing a species list)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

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

// slug -> [scientific name, German name, group]. Selectable in Settings, not seeded as default animals.
const EXTRA_SPECIES: Record<string, [string, string, string]> = {
  schneehase: ['Lepus timidus', 'Schneehase', 'Säugetiere'], kaninchen: ['Oryctolagus cuniculus', 'Wildkaninchen', 'Säugetiere'],
  moschusochse: ['Ovibos moschatus', 'Moschusochse', 'Säugetiere'], wisent: ['Bison bonasus', 'Wisent', 'Säugetiere'],
  steinbock: ['Capra ibex', 'Steinbock', 'Säugetiere'], gams: ['Rupicapra rupicapra', 'Gämse', 'Säugetiere'],
  mufflon: ['Ovis gmelini', 'Mufflon', 'Säugetiere'], polarfuchs: ['Vulpes lagopus', 'Polarfuchs', 'Säugetiere'],
  goldschakal: ['Canis aureus', 'Goldschakal', 'Säugetiere'], wildkatze: ['Felis silvestris', 'Wildkatze', 'Säugetiere'],
  baummarder: ['Martes martes', 'Baummarder', 'Säugetiere'], steinmarder: ['Martes foina', 'Steinmarder', 'Säugetiere'],
  iltis: ['Mustela putorius', 'Iltis', 'Säugetiere'], mauswiesel: ['Mustela nivalis', 'Mauswiesel', 'Säugetiere'],
  maulwurf: ['Talpa europaea', 'Maulwurf', 'Säugetiere'], feldmaus: ['Microtus arvalis', 'Feldmaus', 'Säugetiere'],
  roetelmaus: ['Myodes glareolus', 'Rötelmaus', 'Säugetiere'], bisamratte: ['Ondatra zibethicus', 'Bisamratte', 'Säugetiere'],
  waschbaer: ['Procyon lotor', 'Waschbär', 'Säugetiere'], fledermaus: ['Myotis', 'Fledermaus', 'Säugetiere'],
  siebenschlaefer: ['Glis glis', 'Siebenschläfer', 'Säugetiere'], murmeltier: ['Marmota marmota', 'Murmeltier', 'Säugetiere'],
  lemming: ['Lemmus lemmus', 'Berglemming', 'Säugetiere'], eisbaer: ['Ursus maritimus', 'Eisbär', 'Säugetiere'],
  kegelrobbe: ['Halichoerus grypus', 'Kegelrobbe', 'Säugetiere'], walross: ['Odobenus rosmarus', 'Walross', 'Säugetiere'],
  schweinswal: ['Phocoena phocoena', 'Schweinswal', 'Säugetiere'], delfin: ['Delphinus delphis', 'Delfin', 'Säugetiere'],
  buckelwal: ['Megaptera novaeangliae', 'Buckelwal', 'Säugetiere'], orca: ['Orcinus orca', 'Orca', 'Säugetiere'],
  ratte: ['Rattus norvegicus', 'Ratte', 'Säugetiere'], maus: ['Mus musculus', 'Hausmaus', 'Säugetiere'],
  ziege: ['Capra hircus', 'Ziege', 'Säugetiere'], hund: ['Canis lupus familiaris', 'Hund', 'Säugetiere'], katze: ['Felis catus', 'Katze', 'Säugetiere'],
  graugans: ['Anser anser', 'Graugans', 'Vögel'], kanadagans: ['Branta canadensis', 'Kanadagans', 'Vögel'],
  singschwan: ['Cygnus cygnus', 'Singschwan', 'Vögel'], eiderente: ['Somateria mollissima', 'Eiderente', 'Vögel'],
  gaensesaeger: ['Mergus merganser', 'Gänsesäger', 'Vögel'], haubentaucher: ['Podiceps cristatus', 'Haubentaucher', 'Vögel'],
  kormoran: ['Phalacrocorax carbo', 'Kormoran', 'Vögel'], storch: ['Ciconia ciconia', 'Weißstorch', 'Vögel'],
  moewe: ['Larus', 'Möwe', 'Vögel'], silbermoewe: ['Larus argentatus', 'Silbermöwe', 'Vögel'],
  seeschwalbe: ['Sterna', 'Seeschwalbe', 'Vögel'], austernfischer: ['Haematopus ostralegus', 'Austernfischer', 'Vögel'],
  kiebitz: ['Vanellus vanellus', 'Kiebitz', 'Vögel'], bekassine: ['Gallinago gallinago', 'Bekassine', 'Vögel'],
  waldschnepfe: ['Scolopax rusticola', 'Waldschnepfe', 'Vögel'], taube: ['Columba palumbus', 'Ringeltaube', 'Vögel'],
  kuckuck: ['Cuculus canorus', 'Kuckuck', 'Vögel'], steinadler: ['Aquila chrysaetos', 'Steinadler', 'Vögel'],
  fischadler: ['Pandion haliaetus', 'Fischadler', 'Vögel'], rotmilan: ['Milvus milvus', 'Rotmilan', 'Vögel'],
  wanderfalke: ['Falco peregrinus', 'Wanderfalke', 'Vögel'], turmfalke: ['Falco tinnunculus', 'Turmfalke', 'Vögel'],
  habicht: ['Accipiter gentilis', 'Habicht', 'Vögel'], schneeeule: ['Bubo scandiacus', 'Schneeeule', 'Vögel'],
  uhu: ['Bubo bubo', 'Uhu', 'Vögel'], waldkauz: ['Strix aluco', 'Waldkauz', 'Vögel'],
  birkhuhn: ['Lyrurus tetrix', 'Birkhuhn', 'Vögel'], haselhuhn: ['Tetrastes bonasia', 'Haselhuhn', 'Vögel'],
  schneehuhn: ['Lagopus lagopus', 'Schneehuhn', 'Vögel'], fasan: ['Phasianus colchicus', 'Fasan', 'Vögel'],
  rabenkraehe: ['Corvus corone', 'Rabenkrähe', 'Vögel'], elster: ['Pica pica', 'Elster', 'Vögel'],
  eichelhaeher: ['Garrulus glandarius', 'Eichelhäher', 'Vögel'], amsel: ['Turdus merula', 'Amsel', 'Vögel'],
  rotkehlchen: ['Erithacus rubecula', 'Rotkehlchen', 'Vögel'], kohlmeise: ['Parus major', 'Kohlmeise', 'Vögel'],
  star: ['Sturnus vulgaris', 'Star', 'Vögel'], schwalbe: ['Hirundo rustica', 'Rauchschwalbe', 'Vögel'],
  spatz: ['Passer domesticus', 'Haussperling', 'Vögel'], buchfink: ['Fringilla coelebs', 'Buchfink', 'Vögel'],
  zaunkoenig: ['Troglodytes troglodytes', 'Zaunkönig', 'Vögel'], huhn: ['Gallus gallus', 'Huhn', 'Vögel'],
  papageitaucher: ['Fratercula arctica', 'Papageitaucher', 'Vögel'],
  ringelnatter: ['Natrix natrix', 'Ringelnatter', 'Reptilien & Amphibien'], blindschleiche: ['Anguis fragilis', 'Blindschleiche', 'Reptilien & Amphibien'],
  zauneidechse: ['Lacerta agilis', 'Zauneidechse', 'Reptilien & Amphibien'], grasfrosch: ['Rana temporaria', 'Grasfrosch', 'Reptilien & Amphibien'],
  erdkroete: ['Bufo bufo', 'Erdkröte', 'Reptilien & Amphibien'], feuersalamander: ['Salamandra salamandra', 'Feuersalamander', 'Reptilien & Amphibien'],
  molch: ['Lissotriton vulgaris', 'Teichmolch', 'Reptilien & Amphibien'], schildkroete: ['Emys orbicularis', 'Sumpfschildkröte', 'Reptilien & Amphibien'],
  aal: ['Anguilla anguilla', 'Aal', 'Fische'], zander: ['Sander lucioperca', 'Zander', 'Fische'],
  karpfen: ['Cyprinus carpio', 'Karpfen', 'Fische'], hering: ['Clupea harengus', 'Hering', 'Fische'],
  dorsch: ['Gadus morhua', 'Dorsch', 'Fische'], makrele: ['Scomber scombrus', 'Makrele', 'Fische'],
  stoer: ['Acipenser', 'Stör', 'Fische'], rotauge: ['Rutilus rutilus', 'Rotauge', 'Fische'],
  saibling: ['Salvelinus alpinus', 'Saibling', 'Fische'], hai: ['Squalus acanthias', 'Dornhai', 'Fische'],
  schmetterling: ['Vanessa atalanta', 'Admiral', 'Wirbellose'], biene: ['Apis mellifera', 'Honigbiene', 'Wirbellose'],
  hummel: ['Bombus terrestris', 'Hummel', 'Wirbellose'], hirschkaefer: ['Lucanus cervus', 'Hirschkäfer', 'Wirbellose'],
  marienkaefer: ['Coccinella septempunctata', 'Marienkäfer', 'Wirbellose'], libelle: ['Aeshna', 'Libelle', 'Wirbellose'],
  ameise: ['Formica rufa', 'Rote Waldameise', 'Wirbellose'], spinne: ['Araneus diadematus', 'Kreuzspinne', 'Wirbellose'],
  schnecke: ['Helix pomatia', 'Weinbergschnecke', 'Wirbellose'], krebs: ['Astacus astacus', 'Edelkrebs', 'Wirbellose'],
}

const get = async (url: string) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r
}
const build = Number(new URL((await fetch(API, { redirect: 'manual' })).headers.get('location')!, API).searchParams.get('build'))
mkdirSync('web/public/icons', { recursive: true })
const CREDITS = 'web/public/icons/CREDITS.tsv'
const credits = existsSync(CREDITS) ? readFileSync(CREDITS, 'utf8').trim().split('\n').slice(1) : []

async function fetchIcon(slug: string, name: string): Promise<boolean> {
  if (existsSync(`web/public/icons/${slug}.svg`)) return true
  try {
    // CC0 / PDM only: no BY, NC or SA
    const q = `${API}/images?build=${build}&filter_name=${encodeURIComponent(name.toLowerCase())}&filter_license_by=false&filter_license_nc=false&filter_license_sa=false&page=0&embed_items=true`
    const items = ((await (await get(q)).json()) as any)._embedded.items as any[]
    if (!items.length) { console.warn('NONE ', slug, name); return false }
    const it = items[0]
    const svg = await (await get(it._links.vectorFile.href)).text()
    writeFileSync(`web/public/icons/${slug}.svg`, svg)
    credits.push(`${slug}\t${name}\t${it.uuid}\t${it._links.license.href}\t${it._links.contributor?.title ?? ''}`)
    console.log('ok   ', slug, name)
    return true
  } catch (e) {
    console.warn('FAIL ', slug, name, String(e))
    return false
  }
}

for (const [slug, name] of Object.entries(SPECIES)) await fetchIcon(slug, name)
const found: [string, string, string][] = []
for (const [slug, [sci, de, group]] of Object.entries(EXTRA_SPECIES)) if (await fetchIcon(slug, sci)) found.push([slug, de, group])

writeFileSync(CREDITS, 'slug\tspecies\tphylopic_uuid\tlicense\tcontributor\n' + credits.join('\n') + '\n')
writeFileSync('shared/extra-icons.ts',
  `// Generated by scripts/fetch-icons.ts. slug -> [German name, group]. Selectable icons that are not default animals.\n` +
  `export const EXTRA_ICONS: Record<string, [string, string]> = {\n${found.map(([s, n, g]) => `  ${s}: ['${n}', '${g}'],`).join('\n')}\n}\n`)
