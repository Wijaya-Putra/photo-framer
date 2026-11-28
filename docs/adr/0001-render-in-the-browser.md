# Render the Framed Photo in the browser

The app runs on Vercel, where a function request body is limited to about 4.5 MB, and we want full-size output from camera Photos of 8–25 MB. So we render the Framed Photo in the browser with an HTML canvas instead of with sharp in an API route. The Photo never leaves the device, which also keeps the promise that no EXIF or GPS data is uploaded.

## Considered Options

- Server rendering with a browser-side shrink before upload: rejected because it caps the output size.
- Upload to Vercel Blob storage, then render on the server: rejected for the added storage, cost and privacy concerns.

## Consequences

- Browser canvas size limits now cap the output (iOS Safari allows about 16.7 million pixels per canvas).
- Caption fonts must load in the browser, not on the server.
- Browser rendering can freeze the page or run out of memory, so rendering happens in a Web Worker, the Preview renders at screen size, and full-size renders happen one Photo at a time, only for a download.
