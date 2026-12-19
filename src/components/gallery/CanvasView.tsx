"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildTile, visibleSlots, type Placed } from "@/lib/layout/canvas";
import { thumbnailUrl } from "@/lib/thumbnails";
import type { Photo } from "@/lib/types";

const DRAG_THRESHOLD = 6;
const REDRAW_DISTANCE = 120;

function Card({ photo, slot, onOpen }: { photo: Photo; slot: Placed; onOpen: (id: string) => void }) {
  return (
    <button
      data-photo-id={photo.id}
      onClick={() => onOpen(photo.id)}
      aria-label={`Open ${photo.name}`}
      className="group absolute flex flex-col gap-2 text-left"
      style={{ left: slot.x, top: slot.y, width: slot.width }}
    >
      <span className="block w-full overflow-hidden bg-[#111]" style={{ height: slot.height }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
        <img src={thumbnailUrl(photo)} alt="" decoding="async" draggable={false} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
      </span>
      <span className="block w-full font-mono text-[9px] leading-snug text-white">
        <span className="block truncate font-bold">{photo.name.replace(/\.[^.]+$/, "")}</span>
        <span className="block truncate opacity-60">
          {[new Date(photo.takenAt).getFullYear(), photo.location].filter(Boolean).join(" · ")}
        </span>
      </span>
    </button>
  );
}

export function CanvasView({ photos, onOpen }: { photos: Photo[]; onOpen: (id: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [drawnAt, setDrawnAt] = useState({ x: 0, y: 0 });
  const offset = useRef({ x: 0, y: 0 });
  const drawn = useRef({ x: 0, y: 0 });
  const velocity = useRef({ x: 0, y: 0 });
  const pointer = useRef<{ id: number; x: number; y: number; startX: number; startY: number; time: number } | null>(null);
  const dragged = useRef(false);
  const frame = useRef(0);
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setHint(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  // The layer moves directly; React only re-renders once enough new area has come into view.
  const move = useCallback((dx: number, dy: number) => {
    offset.current = { x: offset.current.x + dx, y: offset.current.y + dy };
    const { x, y } = offset.current;
    if (layer.current) layer.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (Math.hypot(x - drawn.current.x, y - drawn.current.y) > REDRAW_DISTANCE) {
      drawn.current = { x, y };
      startTransition(() => setDrawnAt({ x, y })); // Adding cards must not delay the next frame.
    }
  }, []);

  const pending = useRef({ x: 0, y: 0 });
  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    pending.current = { x: 0, y: 0 };
  }, []);

  // Wheel and arrow keys arrive in jumps; ease each one over a few frames.
  const scrollBy = useCallback(
    (dx: number, dy: number) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return move(dx, dy);
      pending.current = { x: pending.current.x + dx, y: pending.current.y + dy };
      cancelAnimationFrame(frame.current);
      let last = performance.now();
      const step = (now: number) => {
        // Scaled by elapsed time, so it feels the same on 60 Hz and 120 Hz screens.
        const share = 1 - Math.pow(0.75, Math.max(1, now - last) / 16.7);
        last = now;
        const rest = pending.current;
        const done = Math.hypot(rest.x, rest.y) < 0.5;
        const part = done ? rest : { x: rest.x * share, y: rest.y * share };
        pending.current = { x: rest.x - part.x, y: rest.y - part.y };
        move(part.x, part.y);
        if (!done) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [move],
  );

  const glide = useCallback(() => {
    const step = () => {
      const v = velocity.current;
      if (Math.hypot(v.x, v.y) < 0.2) return;
      move(v.x, v.y);
      velocity.current = { x: v.x * 0.93, y: v.y * 0.93 };
      frame.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(step);
  }, [move]);

  useEffect(() => {
    const element = container.current!;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(element);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : 1;
      scrollBy(-e.deltaX * unit, -e.deltaY * unit);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener("wheel", wheel);
      cancelAnimationFrame(frame.current);
    };
  }, [scrollBy]);

  const tile = useMemo(() => buildTile(photos.map((p) => p.width / p.height), size.width, size.height), [photos, size]);
  const slots = size.width ? visibleSlots(tile, drawnAt, size.width, size.height) : [];

  const release = () => {
    if (!pointer.current) return;
    const idle = performance.now() - pointer.current.time > 80;
    pointer.current = null;
    if (!idle && dragged.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) glide();
  };

  return (
    <div
      ref={container}
      tabIndex={0}
      role="region"
      aria-label="Photo canvas. Drag, scroll or use the arrow keys to move."
      className="relative h-full w-full cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
      onPointerDown={(e) => {
        if (e.button !== 0 || pointer.current) return;
        stop();
        dragged.current = false;
        velocity.current = { x: 0, y: 0 };
        pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, time: performance.now() };
      }}
      onPointerMove={(e) => {
        const p = pointer.current;
        if (!p || p.id !== e.pointerId) return;
        if (!dragged.current && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < DRAG_THRESHOLD) return;
        // Capture only once it is a drag, so plain clicks still reach the card.
        if (!dragged.current) e.currentTarget.setPointerCapture(e.pointerId);
        dragged.current = true;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        velocity.current = { x: dx, y: dy };
        pointer.current = { ...p, x: e.clientX, y: e.clientY, time: performance.now() };
        move(dx, dy);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onClickCapture={(e) => {
        // A drag that ends on a card must not open it. Keyboard clicks have detail 0.
        if (dragged.current && e.detail !== 0) e.stopPropagation();
        dragged.current = false;
      }}
      onKeyDown={(e) => {
        const step = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
        if (step) {
          e.preventDefault();
          scrollBy(step[0], step[1]);
        }
      }}
    >
      <div ref={layer} data-testid="canvas-layer" className="absolute left-0 top-0 will-change-transform">
        {slots.map((slot) => (
          <Card key={slot.key} photo={photos[slot.photo]} slot={slot} onOpen={onOpen} />
        ))}
      </div>
      <p className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 whitespace-nowrap transition-opacity duration-1000 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-blue-400" style={{ opacity: hint ? 1 : 0 }}>
        Scroll / drag to move
      </p>
    </div>
  );
}
