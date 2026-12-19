# whimsy.

A photo viewer that runs in the browser. Drop in your photos and explore them as an endless canvas or in six 3D
layouts (snowfall, sphere, particles, wave, helix, cylinder). Photos never leave the device.

## Features

- Stores originals and thumbnails in IndexedDB. No account, no upload server.
- JPEG, PNG, WebP, GIF, AVIF and HEIC/HEIF, up to 50 MB each.
- Capture date and GPS read from EXIF.
- Full-size viewer with download and delete.
- Optional face grouping, computed on the device with models served by this site. Off by default.
- Optional place names from OpenStreetMap, sent coordinates rounded to about 1 km. Off by default.
- Imports photos saved by the previous version of the site.

## Run

Needs Node 20.9 or newer.

```bash
npm ci
npm run dev        # http://localhost:3000
```

## Check

```bash
npm run lint
npm run typecheck
npm test           # unit tests
npm run build
npm run e2e        # browser test of the build; needs Google Chrome installed
```

`npm run e2e` also accepts `HEIC_SAMPLE=<file.heic>` to test HEIC conversion, `SHOTS=<folder>` to keep screenshots
and `BROWSER_CHANNEL=msedge` to use Edge.

## Deploy

Any Node host, or Vercel with no configuration:

```bash
npm ci && npm run build && npm start
```

- Set `NEXT_PUBLIC_SITE_URL` to the public address before building.
- Serve over HTTPS.
- `npm run build` copies the face models into `public/models` (about 12 MB).

## Limits

- The library lives in one browser on one device. Clearing site data deletes it. It is not a backup.
- 3D layouts show at most 300 photos; the canvas shows all of them.
- Face grouping is automatic and can be wrong, especially for small, turned or partly covered faces.
- Without accelerated WebGL, face grouping runs on the CPU and takes several seconds or more per photo.
- The 3D layouts need WebGL 2.
- The public Nominatim service allows one request per second and is not meant for heavy traffic. A busy site
  should use a paid or self-hosted geocoder (`src/lib/geocode.ts`, and the `connect-src` rule in `next.config.ts`).

## Layout

| Path | Contents |
| --- | --- |
| `src/app` | Pages, metadata, styles |
| `src/components` | Interface |
| `src/lib` | Storage, upload, faces, layouts, geocoding |
| `public/demo` | Photos on the landing page |
| `tests`, `e2e` | Unit and browser tests |
