// Location and Shot Date for a Postcard, from the EXIF data, on the device (ADR 0002).
// No GPS data leaves the device: the city list comes from the app's own server, and the lookup runs here.

export interface Gps {
  latitude: number; // degrees, negative in the south
  longitude: number; // degrees, negative in the west
}

/** The EXIF GPS tags, as text: the coordinates in decimal degrees, and the Ref as "N"/"S"/"E"/"W" or ExifReader's description. */
export type GpsTags = Partial<Record<"GPSLatitude" | "GPSLatitudeRef" | "GPSLongitude" | "GPSLongitudeRef", string>>;

/** The Photo's GPS position, or null when a tag is missing or not a number. */
export function gpsFromTags(tags: GpsTags): Gps | null {
  const latitude = Number(tags.GPSLatitude);
  const longitude = Number(tags.GPSLongitude);
  if (!tags.GPSLatitude || !tags.GPSLongitude || !tags.GPSLatitudeRef || !tags.GPSLongitudeRef) return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  // "S" and "South latitude" both start with S; the same for W.
  return {
    latitude: tags.GPSLatitudeRef.startsWith("S") ? -latitude : latitude,
    longitude: tags.GPSLongitudeRef.startsWith("W") ? -longitude : longitude,
  };
}

/** The city list: one city per row, as the columns of public/cities.tsv. */
export interface Cities {
  names: string[];
  countries: string[]; // ISO 3166 alpha-2 codes
  latitudes: Float64Array;
  longitudes: Float64Array;
  populations: Float64Array;
}

/** Reads public/cities.tsv: "name<TAB>country code<TAB>latitude<TAB>longitude<TAB>population" on each line. */
export function parseCities(tsv: string): Cities {
  const rows = tsv.split("\n").filter(Boolean).map((line) => line.split("\t"));
  return {
    names: rows.map((r) => r[0]),
    countries: rows.map((r) => r[1]),
    latitudes: Float64Array.from(rows, (r) => Number(r[2])),
    longitudes: Float64Array.from(rows, (r) => Number(r[3])),
    populations: Float64Array.from(rows, (r) => Number(r[4]) || 0),
  };
}

/** The served path of the city list. Built by scripts/build-cities.mjs. */
export const CITIES_URL = "/cities.tsv";

let citiesLoad: Promise<Cities> | null = null;

/** Loads the city list once. Call it only for the Postcard Layout: the list is about 1 MB. */
export function loadCities(): Promise<Cities> {
  citiesLoad ??= fetch(CITIES_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`The city list did not load (HTTP ${response.status}).`);
      return response.text();
    })
    .then(parseCities)
    .catch((error) => {
      // Forget a failed load, so the next Postcard tries again.
      citiesLoad = null;
      throw error;
    });
  return citiesLoad;
}

const MAX_DISTANCE_KM = 50;
const EARTH_RADIUS_KM = 6371;
const COUNTRY_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

/** About the radius of a city in km, from its population: 16 km for Tokyo, 2 km for one of its wards. */
const cityRadius = (population: number) => Math.sqrt(population) / 200;

/**
 * "City, Country" for the nearest city less than 50 km away, or "" when there is none.
 * The distance is measured to the edge of each city, so a point inside a big city gives that city, not the ward next to it.
 */
// shortcut: a scan of every city (about 30,000) per call, under 1 ms; add a grid index if the lookup shows in a profile.
export function nearestLocation(cities: Cities, gps: Gps): string {
  const rad = Math.PI / 180;
  const lat1 = gps.latitude * rad;
  let best = -1;
  let bestScore = Infinity;
  for (let i = 0; i < cities.names.length; i++) {
    // Haversine distance.
    const lat2 = cities.latitudes[i] * rad;
    const dLat = lat2 - lat1;
    const dLon = (cities.longitudes[i] - gps.longitude) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    const distance = 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
    if (distance >= MAX_DISTANCE_KM) continue;
    const score = distance - cityRadius(cities.populations[i]);
    if (score < bestScore) [best, bestScore] = [i, score];
  }
  if (best < 0) return "";
  const code = cities.countries[best];
  let country = code;
  try {
    country = COUNTRY_NAMES.of(code) ?? code;
  } catch {
    // A code that Intl does not know: show the code.
  }
  return `${cities.names[best]}, ${country}`;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The Shot Date from EXIF DateTimeOriginal ("2024:07:20 14:03:00"), as "Saturday, 20 July 2024", or "". */
// Camera local time with no time-zone change, so the date is read as UTC and never shifts a day.
export function formatShotDate(dateTimeOriginal: string | undefined): string {
  const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(dateTimeOriginal ?? "");
  if (!match) return "";
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Rejects month 13, day 0 and the "0000:00:00" that some cameras write.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return `${WEEKDAYS[date.getUTCDay()]}, ${day} ${MONTHS[month - 1]} ${year}`;
}

/** The Location and Shot Date a Postcard shows. */
export interface PostcardText {
  location: string;
  shotDate: string;
}

/** The typed text, else the EXIF data. The Location from the GPS data needs the city list; without it, the Location is empty. */
export function postcardText(
  photo: { gps: Gps | null; shotDate: string; postcardEdits: { location?: string; shotDate?: string } },
  cities: Cities | null,
): PostcardText {
  return {
    location: photo.postcardEdits.location ?? (cities && photo.gps ? nearestLocation(cities, photo.gps) : ""),
    shotDate: photo.postcardEdits.shotDate ?? photo.shotDate,
  };
}
