# whimsy.

**A whimsical way to explore your visual memories.**

Drop in your photos and wander your library on an endless canvas or in six animated 3D layouts. Everything is stored
in your browser: photos are never uploaded.

**Live:** [whimsyyy.vercel.app](https://whimsyyy.vercel.app)

## Features

- Stores originals and thumbnails in IndexedDB. No account, no upload server.
- JPEG, PNG, WebP, GIF, AVIF and HEIC/HEIF, up to 50 MB each.
- Capture date and GPS read from EXIF.
- Full-size viewer with download and delete.
- Optional face grouping on the device (YuNet finds faces, SFace recognises them), in a background worker.
  Side or blurred views join an existing person instead of creating a new one. Close matches are put to you as
  "Same person?", and any two people can be merged.
  Off by default.
- Optional place names from OpenStreetMap, sent coordinates rounded to about 1 km. Off by default.
- Imports photos saved by the previous version of the site.

## Tech stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS · Three.js (React Three Fiber, Drei) · ONNX Runtime · YuNet · SFace · Motion · IndexedDB (idb)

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
- The face models are in `public/models`; `npm run build` copies the engine into `public/ort`.
  Visitors download about 50 MB the first time they turn face grouping on.

## Limits

- The library lives in one browser on one device. Clearing site data deletes it. It is not a backup.
- Very large libraries (hundreds of photos) make the 3D layouts heavier.
- Face grouping is automatic and can be wrong, especially for small, turned or partly covered faces.
- Face grouping runs on the processor in the background; on a laptop it took about half a second per photo in tests.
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

## Credits

Face models from [OpenCV Zoo](https://github.com/opencv/opencv_zoo): YuNet (MIT) and SFace (Apache-2.0).

## Author

**Suhas Jaineera**: [jaineera.dev](https://jaineera.dev) · [LinkedIn](https://linkedin.com/in/suhas-jaineera-7481b4330) · [GitHub](https://github.com/JaineeraSuhas)
