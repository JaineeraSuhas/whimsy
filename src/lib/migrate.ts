import { openDB } from "idb";
import { LEGACY_DB_NAME } from "./db";
import { fingerprint, ingestFile } from "./ingest";

const FLAG = "whimsy:migrated";

/** Re-imports photos saved by the previous version of the site. The old database is left untouched. */
export async function migrateLegacyLibrary(known: Set<string>) {
  if (localStorage.getItem(FLAG)) return;
  const names = (await indexedDB.databases?.())?.map((d) => d.name);
  if (names && !names.includes(LEGACY_DB_NAME)) return localStorage.setItem(FLAG, "1");

  const legacy = await openDB(LEGACY_DB_NAME);
  try {
    if (legacy.objectStoreNames.contains("photos")) {
      for (const old of await legacy.getAll("photos")) {
        const name: string = old.metadata?.originalName ?? "photo.jpg";
        if (!old.blob || known.has(fingerprint({ name, size: old.blob.size }))) continue;
        const file = new File([old.blob], name, {
          type: old.metadata?.mimeType || old.blob.type,
          lastModified: old.metadata?.date ?? old.createdAt,
        });
        await ingestFile(file, { placeNames: false }).catch((e) => console.warn("Could not import", name, e));
      }
    }
  } finally {
    legacy.close();
  }
  localStorage.setItem(FLAG, "1");
}
