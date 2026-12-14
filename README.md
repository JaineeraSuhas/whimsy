# whimsy.

**A whimsical way to explore your visual memories.**

Drop in your photos and whimsy finds the faces in them, groups them into people, and lets you wander your library on an infinite canvas or in animated 3D layouts. All of it runs in your browser: photos never leave your device.

**Live:** [whimsyyy.vercel.app](https://whimsyyy.vercel.app)

## Features

- **Face detection in the browser.** MediaPipe Face Landmarker (WASM) finds faces and derives bounding boxes from its 478 landmarks.
- **People, automatically.** Faces are clustered into people with hierarchical agglomerative clustering (union-find, average linkage), weighting landmark descriptors, face proportions and skin tone. Pick a person from the radial face selector to see only their photos.
- **Seven ways to browse.** An infinite pan-and-zoom canvas, plus 3D layouts built with Three.js: snowfall, sphere, particles, wave, helix and cylinder.
- **Private by design.** Photos, faces and people are stored locally in IndexedDB.
- **Any photo format.** Drag and drop JPG, PNG, WebP and iPhone HEIC/HEIF (converted on the fly). EXIF capture dates are read so photos keep their real dates.
- **Responsive processing.** Models warm up as soon as the app loads, and photos are processed in a background queue (max 2 at a time) so the UI never blocks.

## Tech stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS · MediaPipe Tasks Vision · Three.js (React Three Fiber, Drei) · Framer Motion · IndexedDB (idb) · Zustand

## Run it locally

```bash
git clone https://github.com/JaineeraSuhas/whimsy.git
cd whimsy
npm install
npm run dev
```

Then open http://localhost:3000 and upload a few photos.

## How it works

1. **Upload**: files are read (HEIC converted), EXIF dates extracted, and saved to IndexedDB.
2. **Detect**: each photo is queued; MediaPipe returns face landmarks, which become boxes and descriptors.
3. **Cluster**: faces are grouped into people (`src/lib/face-clustering.ts`).
4. **Explore**: the canvas or 3D views render the filtered photos; click any photo to open the lightbox.

## Author

**Suhas Jaineera**: [jaineera.dev](https://jaineera.dev) · [LinkedIn](https://linkedin.com/in/suhas-jaineera) · [GitHub](https://github.com/JaineeraSuhas)
