// Builds public/cities.tsv, the city list for the Location lookup (ADR 0002), from GeoNames.
// Data: GeoNames (https://www.geonames.org), CC BY 4.0. Run: node scripts/build-cities.mjs
import { writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";

const SOURCE = "https://download.geonames.org/export/dump/cities15000.zip";
const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`${SOURCE}: HTTP ${response.status}`);
const zip = unzipSync(new Uint8Array(await response.arrayBuffer()));
const rows = strFromU8(zip["cities15000.txt"]).trim().split("\n").map((line) => line.split("\t"));

// GeoNames columns: 1 name, 4 latitude, 5 longitude, 7 feature code, 8 country code, 14 population.
const lines = rows
  // A section of a city (PPLX, such as a ward) is not a city: the Postcard shows the city it is part of.
  .filter((r) => r[7] !== "PPLX")
  // 3 decimals is about 100 m, far below the 50 km limit, and keeps the file near 1 MB.
  // The population sets how far a city reaches (see nearestLocation).
  .map((r) => [r[1], r[8], Number(r[4]).toFixed(3), Number(r[5]).toFixed(3), r[14]].join("\t"));

writeFileSync(new URL("../public/cities.tsv", import.meta.url), lines.join("\n") + "\n");
console.log(`public/cities.tsv: ${lines.length} cities`);
