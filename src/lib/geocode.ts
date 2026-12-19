export interface Coordinates {
  lat: number;
  lon: number;
}

const cache = new Map<string, Promise<string | undefined>>();
let queue: Promise<unknown> = Promise.resolve();
let lastRequest = 0;
const MIN_INTERVAL_MS = 1100; // Nominatim's usage policy allows at most one request per second.

/** Two decimals is about 1 km: enough for a town name without sending the exact spot. */
export const roundCoordinates = ({ lat, lon }: Coordinates) => `${lat.toFixed(2)},${lon.toFixed(2)}`;

export function formatPlace(address: Record<string, string> | undefined): string | undefined {
  if (!address) return undefined;
  const city = address.city || address.town || address.village || address.county;
  return [city, address.state, address.country].filter(Boolean).join(", ") || undefined;
}

async function request(key: string): Promise<string | undefined> {
  const wait = lastRequest + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequest = Date.now();
  const [lat, lon] = key.split(",");
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&lat=${lat}&lon=${lon}`,
    { headers: { "Accept-Language": navigator.language || "en" }, signal: AbortSignal.timeout(8000) },
  );
  if (!response.ok) throw new Error(`Place lookup failed (${response.status})`);
  return formatPlace((await response.json()).address);
}

export function reverseGeocode(coordinates: Coordinates): Promise<string | undefined> {
  const key = roundCoordinates(coordinates);
  let result = cache.get(key);
  if (!result) {
    const run = queue.then(() => request(key));
    queue = run.catch(() => undefined);
    result = run.catch(() => {
      cache.delete(key); // Let a later upload retry.
      return undefined;
    });
    cache.set(key, result);
  }
  return result;
}
