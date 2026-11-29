# Find the Location on the device, from a bundled city list

A Postcard shows the Location ("Tokyo, Japan"), but EXIF stores only GPS coordinates. We turn the coordinates into a Location with a city list in the app (GeoNames cities with more than 15,000 people, about 1 MB), loaded only when the Layout is Postcard. The app takes the nearest city less than 50 km away. The distance is measured to the edge of each city (a radius of about the square root of its population / 200 km), because GeoNames also lists the wards of a big city as cities: a Photo at Tokyo Station gives "Tokyo", not the ward "Chūō". This keeps the promise of ADR 0001: no GPS data leaves the device.

## Considered Options

- An external reverse-geocoding API (for example, Nominatim): more exact, but it sends the Photo's GPS data to a third party.
- No lookup, the user always types the Location: no download, but every Photo needs typing.

## Consequences

- Small towns are not in the list, so the Location shows the nearest bigger city. The user can change it for each Photo.
- The city list is a download of about 1 MB the first time a user picks Postcard.
