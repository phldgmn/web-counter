import { ICONS } from '../../../shared/icons'
import { EXTRA_ICONS } from '../../../shared/extra-icons'

export type IconEntry = { slug: string; name: string; group: string }

export const ICON_LIST: IconEntry[] = [
  ...Object.entries(ICONS).map(([slug, name]) => ({ slug, name, group: 'Standard' })),
  ...Object.entries(EXTRA_ICONS)
    .map(([slug, [name, group]]) => ({ slug, name, group }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de')),
]

export const ICON_NAMES: Record<string, string> = Object.fromEntries(ICON_LIST.map((i) => [i.slug, i.name]))
