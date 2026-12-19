"use client";

import { useEffect, useState } from "react";

/** Object URL for a blob. `key` identifies the content, so a re-read of the same record keeps its URL. */
export function useBlobUrl(blob: Blob | undefined, key: string | undefined) {
  const [state, setState] = useState<{ key: string; url: string }>();
  const ready = Boolean(blob);
  useEffect(() => {
    if (!blob || !key) return;
    const url = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL only exists once the effect has made it
    setState({ key, url });
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key, not blob identity, marks a change
  }, [key, ready]);
  return state && state.key === key ? state.url : undefined;
}
