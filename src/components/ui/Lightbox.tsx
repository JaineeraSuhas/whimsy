'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Download, Trash2, X } from 'lucide-react';
import { useBlobUrl } from '@/hooks/use-blob-url';
import { deletePhoto, getOriginal } from '@/lib/db';
import type { Original, Photo } from '@/lib/types';

interface LightboxProps {
  photo: Photo | null;
  imageUrl: string; // pre-generated, passed from parent to avoid double blob creation
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
}

export default function Lightbox({
  photo,
  imageUrl,
  onClose,
  onNext,
  onPrev,
}: LightboxProps) {
  const touchStartX = useRef<number>(0);
  const [original, setOriginal] = useState<Original>();
  const id = photo?.id;

  useEffect(() => {
    let active = true;
    if (id) void getOriginal(id).then((o) => active && setOriginal(o));
    return () => {
      active = false;
    };
  }, [id]);

  const current = original && original.id === id ? original : undefined;
  const fullUrl = useBlobUrl(current && (current.display ?? current.file), current?.id);
  const downloadUrl = useBlobUrl(current?.file, current && `download-${current.id}`);

  const remove = async () => {
    if (!photo || !confirm(`Delete "${photo.name}" from your library?`)) return;
    onClose();
    await deletePhoto(photo.id);
  };

  // Keyboard navigation
  useEffect(() => {
    if (!photo) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && onNext) onNext();
      if (e.key === 'ArrowLeft' && onPrev) onPrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [photo, onClose, onNext, onPrev]);

  // Touch swipe support
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(dx) > 60) {
      if (dx < 0 && onNext) onNext();
      else if (dx > 0 && onPrev) onPrev();
    }
  };

  if (!photo) return null;

  return (
    <AnimatePresence>
      {/* Full-screen backdrop — tap anywhere to close */}
      <motion.div
        key="lightbox-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        role="dialog"
        data-viewer
        className="fixed inset-0 z-[10000] bg-black/98 backdrop-blur-2xl flex items-center justify-center select-none"
        onClick={onClose}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Image wrapper */}
        <motion.div
          key={photo.id}
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative max-w-[92vw] max-h-[80vh] flex items-center justify-center"
          onClick={(e) => e.stopPropagation()} // don't close when clicking image
        >
          <img
            src={fullUrl ?? imageUrl}
            data-full={Boolean(fullUrl)}
            alt={photo.name}
            className="max-w-[92vw] max-h-[80vh] object-contain rounded-xl select-none shadow-[0_32px_80px_rgba(0,0,0,0.9)]"
            draggable={false}
          />

        </motion.div>

        {/* Controls sit at the edges of the screen, clear of the photo. */}
        <div className="absolute top-4 left-4 flex gap-2" onClick={(e) => e.stopPropagation()}>
          {downloadUrl && (
            <a href={downloadUrl} download={photo.name} aria-label="Download original" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white cursor-pointer backdrop-blur-xl">
              <Download className="w-5 h-5" />
            </a>
          )}
          <button onClick={remove} aria-label="Delete photo" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white cursor-pointer backdrop-blur-xl">
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
        <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white cursor-pointer backdrop-blur-xl">
          <X className="w-5 h-5" />
        </button>
        {onPrev && (
          <button onClick={(e) => { e.stopPropagation(); onPrev(); }} className="left-2 absolute top-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full bg-black/40 text-white/70 hover:text-white cursor-pointer" aria-label="Previous">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
        )}
        {onNext && (
          <button onClick={(e) => { e.stopPropagation(); onNext(); }} className="right-2 absolute top-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full bg-black/40 text-white/70 hover:text-white cursor-pointer" aria-label="Next">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
