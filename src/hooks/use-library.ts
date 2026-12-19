"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { listPeople, listPhotos, onLibraryChange } from "@/lib/db";
import { getScanStatus, onScanStatus } from "@/lib/faces/pipeline";
import type { Person, Photo } from "@/lib/types";

interface Library {
  photos: Photo[];
  people: Person[];
  loaded: boolean;
  error?: string;
}

export function useLibrary(): Library {
  const [library, setLibrary] = useState<Library>({ photos: [], people: [], loaded: false });
  useEffect(() => {
    let active = true;
    let loading = false;
    let stale = false;
    // Coalesces bursts of changes (uploads, face scans) into one read at a time.
    const load = async () => {
      if (loading) {
        stale = true;
        return;
      }
      loading = true;
      try {
        do {
          stale = false;
          const [photos, people] = await Promise.all([listPhotos(), listPeople()]);
          if (active) setLibrary({ photos, people, loaded: true });
        } while (stale && active);
      } catch (e) {
        console.error(e);
        if (active) {
          setLibrary({ photos: [], people: [], loaded: true, error: "This browser is blocking local storage, so photos cannot be saved. Try a normal (not private) window." });
        }
      } finally {
        loading = false;
      }
    };
    const unsubscribe = onLibraryChange(load);
    void load();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return library;
}

export const useScanStatus = () => useSyncExternalStore(onScanStatus, getScanStatus, getScanStatus);
