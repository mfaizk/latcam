import type { LocationGeocodedAddress } from 'expo-location';

export type CoordFormat = 'decimal' | 'dms';

/** 28.613939 → 28°36'50.2"N */
export function toDms(value: number, isLat: boolean): string {
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  const dir = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  return `${deg}°${String(min).padStart(2, '0')}'${sec.toFixed(1).padStart(4, '0')}"${dir}`;
}

export function formatCoords(lat: number, lng: number, format: CoordFormat): string {
  if (format === 'dms') return `${toDms(lat, true)}  ${toDms(lng, false)}`;
  return `${Math.abs(lat).toFixed(6)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(6)}° ${lng >= 0 ? 'E' : 'W'}`;
}

/** 0–360° → N, NE, E … */
export function compassPoint(deg: number): string {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export type GpsQuality = 'none' | 'poor' | 'fair' | 'good';

export function gpsQuality(accuracy: number | null | undefined): GpsQuality {
  if (accuracy == null) return 'none';
  if (accuracy <= 15) return 'good';
  if (accuracy <= 50) return 'fair';
  return 'poor';
}

/** GMT+05:30 */
export function tzOffset(date: Date): string {
  const off = -date.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const h = String(Math.floor(Math.abs(off) / 60)).padStart(2, '0');
  const m = String(Math.abs(off) % 60).padStart(2, '0');
  return `GMT${sign}${h}:${m}`;
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatDateTime(date: Date): string {
  return `${formatDate(date)}, ${formatTime(date)} ${tzOffset(date)}`;
}

/** Build a readable one-line address from a reverse-geocode result. */
export function formatAddress(g: LocationGeocodedAddress): string {
  if (g.formattedAddress) return g.formattedAddress;
  const street = [g.streetNumber, g.street].filter(Boolean).join(' ');
  const parts = [g.name !== street ? g.name : null, street, g.district, g.city, g.region, g.postalCode, g.country];
  const seen = new Set<string>();
  return parts
    .filter((p): p is string => !!p && !seen.has(p) && !!seen.add(p))
    .join(', ');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function mapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

export function fileNameOf(uri: string): string {
  return uri.split('/').pop() ?? uri;
}

/** Timestamp encoded in latcam_<ms>.jpg, used for photos without a ledger record. */
export function dateFromFileName(uri: string): Date | null {
  const m = fileNameOf(uri).match(/latcam_(\d+)\.jpg/);
  return m ? new Date(parseInt(m[1], 10)) : null;
}
