export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(`${status} ${code}`)
  }
}

export type Profile = { id: number; name: string }
export type Animal = { id: number; name: string; icon: string; sortOrder: number; archived: boolean; today: number; total: number }
export type SightingInput = { id: string; animalId: number; seenAt: string; lat?: number; lon?: number; accuracy?: number }
export type Sighting = { id: string; animalId: number; animalName: string; icon: string; seenAt: string; lat: number | null; lon: number | null; accuracy: number | null }

export async function api<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const code = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'unknown'
    if (res.status === 401 && path !== '/api/login') window.dispatchEvent(new Event('wt:unauthorized'))
    throw new ApiError(res.status, code)
  }
  return (res.status === 204 || res.status === 201 && !res.headers.get('content-type')?.includes('json') ? undefined : await res.json()) as T
}

export const login = (pin: string) => api('POST', '/api/login', { pin })
export const logout = () => api('POST', '/api/logout')
export const listProfiles = () => api<Profile[]>('GET', '/api/profiles')
export const createProfile = (name: string) => api<Profile>('POST', '/api/profiles', { name })
export const listAnimals = (pid: number, since: string) => api<Animal[]>('GET', `/api/profiles/${pid}/animals?since=${encodeURIComponent(since)}`)
export const createAnimal = (pid: number, name: string, icon: string) => api<Animal>('POST', `/api/profiles/${pid}/animals`, { name, icon })
export const patchAnimal = (id: number, p: { name?: string; icon?: string; archived?: boolean }) => api<Animal>('PATCH', `/api/animals/${id}`, p)
export const reorderAnimals = (pid: number, ids: number[]) => api('PUT', `/api/profiles/${pid}/animals/order`, { ids })
export const postSighting = (s: SightingInput) => api('POST', '/api/sightings', s)
export const deleteSighting = (id: string) => api('DELETE', `/api/sightings/${id}`)
export const listGeoSightings = (pid: number, since?: string) =>
  api<Sighting[]>('GET', `/api/profiles/${pid}/sightings/geo${since ? `?since=${encodeURIComponent(since)}` : ''}`)
export const listSightings = (pid: number, before?: string) =>
  api<Sighting[]>('GET', `/api/profiles/${pid}/sightings?limit=100${before ? `&before=${encodeURIComponent(before)}` : ''}`)
