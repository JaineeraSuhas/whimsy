"use client";

import { ChevronLeft, ChevronRight, Download, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useBlobUrl } from "@/hooks/use-blob-url";
import { deletePhoto, getOriginal } from "@/lib/db";
import type { Original, Photo } from "@/lib/types";

interface Props {
  photos: Photo[];
  photoId: string;
  onChange: (id: string | null) => void;
}

const button = "rounded-full border border-white/20 bg-black/60 p-3 text-white backdrop-blur-xl hover:bg-black/90";

export function Lightbox({ photos, photoId, onChange }: Props) {
  const index = photos.findIndex((p) => p.id === photoId);
  const photo = photos[index];
  const [original, setOriginal] = useState<Original>();
  const dialog = useRef<HTMLDialogElement>(null);
  const touchX = useRef(0);

  useEffect(() => {
    let active = true;
    void getOriginal(photoId).then((o) => active && setOriginal(o));
    return () => {
      active = false;
    };
  }, [photoId]);

  const current = original?.id === photoId ? original : undefined;
  const fullUrl = useBlobUrl(current && (current.display ?? current.file), current?.id);
  const preview = useBlobUrl(photo?.thumbnail, photo?.id);
  const downloadUrl = useBlobUrl(current?.file, current && `download-${current.id}`);

  // showModal gives focus trapping and Escape handling for free.
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  if (!photo) return null;
  const go = (step: number) => {
    const next = photos[index + step];
    if (next) onChange(next.id);
  };
  const remove = async () => {
    if (!confirm(`Delete "${photo.name}" from your library?`)) return;
    const next = photos[index + 1] ?? photos[index - 1];
    onChange(next?.id ?? null);
    await deletePhoto(photo.id);
  };

  return (
    <dialog
      ref={dialog}
      aria-label={photo.name}
      onClose={() => onChange(null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white"
    >
      <div className="flex h-full flex-col">
        <div className="flex justify-end gap-2 p-4">
          {downloadUrl && (
            <a href={downloadUrl} download={photo.name} aria-label="Download original" className={button}>
              <Download className="h-5 w-5" />
            </a>
          )}
          <button onClick={remove} aria-label="Delete photo" className={button}>
            <Trash2 className="h-5 w-5" />
          </button>
          <button onClick={() => onChange(null)} aria-label="Close" className={button}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div
          className="relative flex min-h-0 flex-1 items-center justify-center px-4"
          onClick={(e) => e.target === e.currentTarget && onChange(null)}
        >
          {(fullUrl ?? preview) && (
            // eslint-disable-next-line @next/next/no-img-element -- local blob URL
            <img src={fullUrl ?? preview} data-full={Boolean(fullUrl)} alt={photo.name} className="max-h-full max-w-full rounded-xl object-contain" />
          )}
          {index > 0 && (
            <button onClick={() => go(-1)} aria-label="Previous photo" className={`${button} absolute left-3`}>
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {index < photos.length - 1 && (
            <button onClick={() => go(1)} aria-label="Next photo" className={`${button} absolute right-3`}>
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="p-4 text-center text-xs text-white/70">
          <p className="truncate font-medium text-white">{photo.name}</p>
          <p>
            {new Date(photo.takenAt).toLocaleDateString(undefined, { dateStyle: "medium" })} · {photo.width} × {photo.height}
            {photo.location && ` · ${photo.location}`}
          </p>
          {photo.location && <p className="text-white/40">Place name © OpenStreetMap contributors</p>}
        </div>
      </div>
    </dialog>
  );
}
