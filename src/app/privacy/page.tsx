import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy | whimsy." };

export default function Privacy() {
  return (
    <main className="h-dvh max-w-2xl flex flex-col gap-5 overflow-auto text-white/80" style={{ margin: "0 auto", padding: 32 }}>
      <Link href="/" className="text-2xl font-bold tracking-tighter text-white">whimsy.</Link>
      <h1 className="text-3xl font-bold text-white">Privacy</h1>
      <p>Your photos are stored in this browser&apos;s own database. There are no accounts, no analytics and no server that receives your photos.</p>
      <p>Clearing your browser data, or using Reset library, deletes them. Keep your originals somewhere else: this is a viewer, not a backup.</p>
      <h2 className="text-xl font-bold text-white">Place names (off by default)</h2>
      <p>If you turn this on, the GPS position in each photo is rounded to about 1 km and sent to OpenStreetMap&apos;s Nominatim service, which returns a town name. That service also sees your IP address. Data © OpenStreetMap contributors.</p>
      <h2 className="text-xl font-bold text-white">Face grouping (off by default)</h2>
      <p>If you turn this on, models downloaded from this site analyse faces on your device (about 50 MB, downloaded once). Face data is stored only in this browser, and turning the feature off deletes it.</p>
      <h2 className="text-xl font-bold text-white">Hosting</h2>
      <p>Like any website, the host serving these pages may keep standard access logs.</p>
    </main>
  );
}
