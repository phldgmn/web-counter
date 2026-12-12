export const geo = $state<{ lat: number; lon: number; accuracy: number; at: number; status: 'ok' | 'off' | 'pending' }>({
  lat: 0, lon: 0, accuracy: 0, at: 0, status: 'pending',
})

if (navigator.geolocation) {
  navigator.geolocation.watchPosition(
    (p) => {
      geo.lat = p.coords.latitude
      geo.lon = p.coords.longitude
      geo.accuracy = p.coords.accuracy
      geo.at = Date.now()
      geo.status = 'ok'
    },
    () => (geo.status = 'off'),
    { enableHighAccuracy: true, maximumAge: 30000 },
  )
} else geo.status = 'off'

export function currentFix() {
  return geo.at && Date.now() - geo.at <= 120000 ? { lat: geo.lat, lon: geo.lon, accuracy: geo.accuracy } : null
}
