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
          className="relative max-w-[92vw] max-h-[88vh] flex items-center justify-center"
          onClick={(e) => e.stopPropagation()} // don't close when clicking image
        >
          <img
            src={fullUrl ?? imageUrl}
            data-full={Boolean(fullUrl)}
            alt={photo.name}
            className="max-w-[92vw] max-h-[88vh] object-contain rounded-xl select-none shadow-[0_32px_80px_rgba(0,0,0,0.9)]"
            draggable={false}
          />

          <div className="absolute top-4 left-4 md:top-6 md:left-6 z-[10000] flex gap-2">
            {downloadUrl && (
              <a href={downloadUrl} download={photo.name} aria-label="Download original" className="p-3 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white">
                <Download className="w-5 h-5" />
              </a>
            )}
            <button onClick={remove} aria-label="Delete photo" className="p-3 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white">
              <Trash2 className="w-5 h-5" />
            </button>
          </div>

          {/* Close button — positioned ON the image top right */}
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 md:top-6 md:right-6 z-[10000] p-3 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white transition-all duration-300 cursor-pointer active:scale-95 shadow-2xl backdrop-blur-xl"
          >
            <X className="w-5 h-5 md:w-6 md:h-6" />
          </button>

          {/* Left swipe hint on sides */}
          {onPrev && (
            <button
              onClick={(e) => { e.stopPropagation(); onPrev(); }}
              className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-14 p-4 rounded-full text-white/30 hover:text-white/80 transition-colors cursor-pointer"
              aria-label="Previous"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
          )}
          {onNext && (
            <button
              onClick={(e) => { e.stopPropagation(); onNext(); }}
              className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-14 p-4 rounded-full text-white/30 hover:text-white/80 transition-colors cursor-pointer"
              aria-label="Next"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
