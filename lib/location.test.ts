import { describe, expect, it } from "vitest";
import { formatShotDate, gpsFromTags, nearestLocation, parseCities, postcardText } from "./location";

// Rows in the public/cities.tsv format, with GeoNames coordinates and populations.
const cities = parseCities(
  [
    "Tokyo\tJP\t35.6895\t139.6917\t9733276",
    // A ward of Tokyo: GeoNames lists it as a city too.
    "Chūō\tJP\t35.6706\t139.772\t169179",
    "Yokohama\tJP\t35.4472\t139.6425\t3574443",
    "Buenos Aires\tAR\t-34.6131\t-58.3772\t13076300",
    "Reykjavík\tIS\t64.1355\t-21.8954\t118918",
  ].join("\n"),
);

describe("Location", () => {
  it("gives 'Tokyo, Japan' at Tokyo Station, not the ward next to it", () => {
    // Tokyo Station is about 1 km from the Chūō point and 7 km from the Tokyo point.
    expect(nearestLocation(cities, { latitude: 35.681, longitude: 139.767 })).toBe("Tokyo, Japan");
  });

  it("gives the city the Photo is in when a bigger city is near", () => {
    // Yokohama, about 28 km from Tokyo.
    expect(nearestLocation(cities, { latitude: 35.45, longitude: 139.64 })).toBe("Yokohama, Japan");
  });

  it("gives an empty Location for a point at sea", () => {
    // The Pacific, about 300 km east of Tokyo.
    expect(nearestLocation(cities, { latitude: 35.5, longitude: 143 })).toBe("");
  });

  it("gives the right sign for southern and western Ref values", () => {
    const gps = gpsFromTags({
      GPSLatitude: "34.6131",
      GPSLatitudeRef: "S",
      GPSLongitude: "58.3772",
      GPSLongitudeRef: "W",
    });
    expect(gps).toEqual({ latitude: -34.6131, longitude: -58.3772 });
    expect(nearestLocation(cities, gps!)).toBe("Buenos Aires, Argentina");
  });

  it("has no GPS data when a tag is missing", () => {
    expect(gpsFromTags({ GPSLatitude: "35.6", GPSLatitudeRef: "N" })).toBeNull();
    expect(gpsFromTags({})).toBeNull();
  });
});

describe("Shot Date", () => {
  it("gives the weekday from the date", () => {
    expect(formatShotDate("2024:07:20 14:03:00")).toBe("Saturday, 20 July 2024");
  });

  it("is empty for a value that is not an EXIF date", () => {
    for (const bad of [undefined, "", "0000:00:00 00:00:00", "2024:13:01 00:00:00", "garbage"]) {
      expect(formatShotDate(bad), String(bad)).toBe("");
    }
  });
});

describe("Postcard text", () => {
  const tokyo = { gps: { latitude: 35.68, longitude: 139.76 }, shotDate: "Saturday, 20 July 2024" };

  it("comes from the EXIF data when the user typed nothing", () => {
    expect(postcardText({ ...tokyo, postcardEdits: {} }, cities)).toEqual({
      location: "Tokyo, Japan",
      shotDate: "Saturday, 20 July 2024",
    });
  });

  it("shows typed text as typed, an empty box included", () => {
    expect(postcardText({ ...tokyo, postcardEdits: { location: "home", shotDate: "" } }, cities)).toEqual({
      location: "home",
      shotDate: "",
    });
  });

  it("has an empty Location before the city list loads", () => {
    expect(postcardText({ ...tokyo, postcardEdits: {} }, null).location).toBe("");
  });
});
