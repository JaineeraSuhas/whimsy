"use client";

import { useCallback, useState } from "react";
import { listPhotos } from "@/lib/db";
import { scanFaces } from "@/lib/faces/pipeline";
import { fingerprint, ingestFile } from "@/lib/ingest";
import type { Settings } from "@/lib/settings";

export interface UploadState {
  busy: boolean;
  done: number;
  total: number;
  problems: string[];
}

const IDLE: UploadState = { busy: false, done: 0, total: 0, problems: [] };

export function useUploader(settings: Settings, onAdded: () => void) {
  const [state, setState] = useState<UploadState>(IDLE);

  const upload = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setState({ ...IDLE, busy: true, total: files.length });
      const problems: string[] = [];
      let added = 0;
      try {
        // Ask the browser not to evict the library when disk space runs low.
        void navigator.storage?.persist?.().catch(() => false);
        const known = new Set((await listPhotos()).map(fingerprint));
        for (const [index, file] of files.entries()) {
          try {
            if (known.has(fingerprint(file))) problems.push(`${file.name}: already in your library`);
            else {
              await ingestFile(file, { placeNames: settings.placeNames });
              known.add(fingerprint(file));
              added++;
            }
          } catch (error) {
            const full = error instanceof DOMException && error.name === "QuotaExceededError";
            const reason = full ? "not enough browser storage" : error instanceof Error ? error.message : "failed";
            problems.push(`${file.name}: ${reason}`);
          }
          setState({ busy: true, done: index + 1, total: files.length, problems: [...problems] });
        }
      } catch (error) {
        console.error(error);
        problems.push("Your browser's storage could not be opened.");
      }
      setState({ busy: false, done: files.length, total: files.length, problems });
      if (added > 0) {
        onAdded();
        if (settings.faces) void scanFaces();
      }
    },
    [settings, onAdded],
  );

  const dismiss = useCallback(() => setState((s) => ({ ...s, problems: [] })), []);
  return { state, upload, dismiss };
}
