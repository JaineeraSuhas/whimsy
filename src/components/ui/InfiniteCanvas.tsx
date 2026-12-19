import React, { useEffect, useRef, ReactNode } from "react";

function mapLinear(value: number, inMin: number, inMax: number, outMin: number, outMax: number) {
  if (inMax === inMin) return outMin;
  const t = (value - inMin) / (inMax - inMin);
  return outMin + t * (outMax - outMin);
}

function mapSpeedUiToInternal(ui: number) {
  const clamped = Math.max(0.1, Math.min(1, ui));
  return mapLinear(clamped, 0.1, 1, 0.1, 2);
}

function mapEaseUiToInternal(ui: number) {
  const clamped = Math.max(0, Math.min(1, ui));
  return mapLinear(clamped, 0, 1, 0.01, 0.2);
}

export interface InfiniteCanvasProps {
  children: ReactNode;
  scrollSpeed?: number;
  dragSpeed?: number;
  ease?: number;
  enableDrag?: boolean;
  parallaxEnabled?: boolean;
  parallaxIntensity?: number;
  className?: string;
  contentWidth?: number;
  contentHeight?: number;
  /** Called with the card's data-card number on a click or tap that was not a drag. */
  onItemClick?: (index: number) => void;
  /** Changes only when the set of cards does. The canvas is measured again then, and only then. */
  layoutKey: string;
}

export const InfiniteCanvas: React.FC<InfiniteCanvasProps> = React.memo(({
  children,
  scrollSpeed = 0.4,
  dragSpeed = 0.5,
  ease = 0.3,
  enableDrag = true,
  parallaxEnabled = true,
  parallaxIntensity = 1,
  className = "",
  contentWidth,
  contentHeight,
  onItemClick,
  layoutKey,
}) => {
  const internalScrollSpeed = mapSpeedUiToInternal(scrollSpeed);
  const internalDragSpeed = mapSpeedUiToInternal(dragSpeed);
  const internalEase = mapEaseUiToInternal(ease);

  const containerRef = useRef<HTMLDivElement>(null);
  const elementsRef = useRef<{
    element: HTMLElement;
    x: number;
    y: number;
    width: number;
    height: number;
    ease: number;
    shown: boolean | null;
    transform: string;
    originalStyles: Partial<CSSStyleDeclaration>;
  }[]>([]);

  const scroll = useRef({
    ease: internalEase,
    current: { x: 0, y: 0 },
    target: { x: 0, y: 0 },
    last: { x: 0, y: 0 },
    delta: { x: { c: 0, t: 0 }, y: { c: 0, t: 0 } },
  });

  const isDragging = useRef(false);
  const drag = useRef({ startX: 0, startY: 0, scrollX: 0, scrollY: 0 });
  const mouse = useRef({ x: { t: 0.5, c: 0.5 }, y: { t: 0.5, c: 0.5 }, press: { t: 0, c: 0 } });

  const winW = useRef(typeof window !== "undefined" ? window.innerWidth : 1920);
  const winH = useRef(typeof window !== "undefined" ? window.innerHeight : 1080);
  const parentDimensions = useRef({ width: 0, height: 0 });

  const rafId = useRef<number | null>(null);
  const clickHandler = useRef(onItemClick);
  useEffect(() => {
    clickHandler.current = onItemClick;
  }, [onItemClick]);

  // Read clicks from the container, so that the end of a drag does not open a photo.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let start = { x: 0, y: 0 };
    let dragged = false;
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY };
      dragged = false;
    };
    const move = (e: PointerEvent) => {
      if (e.buttons && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) dragged = true;
    };
    const click = (e: MouseEvent) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>("[data-card]");
      if (card && !dragged) clickHandler.current?.(Number(card.dataset.card));
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("click", click);
    return () => {
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("click", click);
    };
  }, []);
  const resizeTimeoutId = useRef<number | null>(null);

  const initializeInfiniteCanvas = (parentElement: HTMLElement) => {
    if (typeof window !== "undefined") {
      winW.current = window.innerWidth;
      winH.current = window.innerHeight;
    }

    const parentRect = parentElement.getBoundingClientRect();

    const baseChildren = Array.from(parentElement.children) as HTMLElement[];

    // Measure every card before moving any of them.
    const measured = baseChildren.map((child) => ({ child, rect: child.getBoundingClientRect() }));

    let contentMaxX = parentRect.width;
    let contentMaxY = parentRect.height;
    measured.forEach(({ rect }) => {
      contentMaxX = Math.max(contentMaxX, rect.right - parentRect.left);
      contentMaxY = Math.max(contentMaxY, rect.bottom - parentRect.top);
    });
    const parentWidth = contentWidth ? contentWidth : contentMaxX;
    const parentHeight = contentHeight ? contentHeight : contentMaxY;

    elementsRef.current = measured.map(({ child, rect }) => {
      const originalStyles = {
        position: child.style.position,
        left: child.style.left,
        top: child.style.top,
        width: child.style.width,
        height: child.style.height,
        margin: child.style.margin,
        transform: child.style.transform,
      };
      Object.assign(child.style, {
        position: "absolute",
        left: "0px",
        top: "0px",
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: "0",
        userSelect: "none",
      });
      return {
        element: child,
        x: rect.left - parentRect.left,
        y: rect.top - parentRect.top,
        width: rect.width,
        height: rect.height,
        ease: Math.random() * 0.5 + 0.5, // parallax weight
        shown: null as boolean | null,
        transform: "",
        originalStyles,
      };
    });

    // The scroll position is deliberately kept, so a rebuild (resize, new photos) does not jump.
    parentDimensions.current = { width: parentWidth, height: parentHeight };
  };

  const cleanupInfiniteCanvas = () => {
    elementsRef.current.forEach(({ element, originalStyles }) => {
      Object.assign(element.style, originalStyles, { opacity: "", visibility: "", pointerEvents: "" });
    });
    elementsRef.current = [];
  };

  useEffect(() => {
    const parentElement = containerRef.current;
    if (!parentElement) return;

    // Small delay ensures child layout metrics are fully computed by the browser
    const initTimer = setTimeout(() => {
      initializeInfiniteCanvas(parentElement);
    }, 100);

    const handleWindowResize = () => {
      if (typeof window !== "undefined") {
        winW.current = window.innerWidth;
        winH.current = window.innerHeight;
      }
    };

    const handleParentResize = () => {
      if (resizeTimeoutId.current !== null) {
        clearTimeout(resizeTimeoutId.current);
      }
      resizeTimeoutId.current = window.setTimeout(() => {
        if (parentElement) {
          cleanupInfiniteCanvas();
          initializeInfiniteCanvas(parentElement);
        }
        resizeTimeoutId.current = null;
      }, 100);
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(handleParentResize);
      resizeObserver.observe(parentElement);
    }
    window.addEventListener("resize", handleWindowResize);

    return () => {
      clearTimeout(initTimer);
      window.removeEventListener("resize", handleWindowResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (resizeTimeoutId.current !== null) {
        clearTimeout(resizeTimeoutId.current);
      }
      cleanupInfiniteCanvas();
    };
  }, [layoutKey]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest?.("[role=dialog]")) return; // Leave the photo viewer alone.
      e.preventDefault();
      scroll.current.target.x -= e.deltaX * internalScrollSpeed;
      scroll.current.target.y -= e.deltaY * internalScrollSpeed;
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => window.removeEventListener("wheel", handleWheel);
  }, [internalScrollSpeed]);

  useEffect(() => {
    const parentElement = containerRef.current;
    if (!parentElement || !enableDrag) return;

    const handleMouseDown = (e: MouseEvent) => {
      e.preventDefault();
      isDragging.current = true;
      document.documentElement.classList.add("dragging");
      mouse.current.press.t = 1;
      drag.current.startX = e.clientX;
      drag.current.startY = e.clientY;
      drag.current.scrollX = scroll.current.target.x;
      drag.current.scrollY = scroll.current.target.y;
    };

    const handleMouseUp = () => {
      isDragging.current = false;
      document.documentElement.classList.remove("dragging");
      mouse.current.press.t = 0;
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouse.current.x.t = e.clientX / winW.current;
      mouse.current.y.t = e.clientY / winH.current;

      if (isDragging.current) {
        const dx = e.clientX - drag.current.startX;
        const dy = e.clientY - drag.current.startY;
        scroll.current.target.x = drag.current.scrollX + dx * internalDragSpeed;
        scroll.current.target.y = drag.current.scrollY + dy * internalDragSpeed;
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        isDragging.current = true;
        mouse.current.press.t = 1;
        drag.current.startX = touch.clientX;
        drag.current.startY = touch.clientY;
        drag.current.scrollX = scroll.current.target.x;
        drag.current.scrollY = scroll.current.target.y;
      }
    };

    const handleTouchEnd = () => {
      isDragging.current = false;
      mouse.current.press.t = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && isDragging.current) {
        e.preventDefault();
        const touch = e.touches[0];
        
        mouse.current.x.t = touch.clientX / winW.current;
        mouse.current.y.t = touch.clientY / winH.current;
        const dx = touch.clientX - drag.current.startX;
        const dy = touch.clientY - drag.current.startY;
        
        // Exact 1:1 mapping directly matching desktop
        scroll.current.target.x = drag.current.scrollX + dx * internalDragSpeed;
        scroll.current.target.y = drag.current.scrollY + dy * internalDragSpeed;
      }
    };

    parentElement.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("mousemove", handleMouseMove);
    parentElement.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      parentElement.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("mousemove", handleMouseMove);
      parentElement.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, [enableDrag, internalDragSpeed]);

  useEffect(() => {
    scroll.current.ease = internalEase;
  }, [internalEase]);

  const render = () => {
    scroll.current.current.x += (scroll.current.target.x - scroll.current.current.x) * scroll.current.ease;
    scroll.current.current.y += (scroll.current.target.y - scroll.current.current.y) * scroll.current.ease;

    scroll.current.delta.x.t = scroll.current.current.x - scroll.current.last.x;
    scroll.current.delta.y.t = scroll.current.current.y - scroll.current.last.y;
    scroll.current.delta.x.c += (scroll.current.delta.x.t - scroll.current.delta.x.c) * 0.04;
    scroll.current.delta.y.c += (scroll.current.delta.y.t - scroll.current.delta.y.c) * 0.04;

    mouse.current.x.c += (mouse.current.x.t - mouse.current.x.c) * 0.04;
    mouse.current.y.c += (mouse.current.y.t - mouse.current.y.c) * 0.04;
    mouse.current.press.c += (mouse.current.press.t - mouse.current.press.c) * 0.04;

    const settle = (value: number, target: number) => (Math.abs(target - value) < 0.001 ? target : value);
    mouse.current.x.c = settle(mouse.current.x.c, mouse.current.x.t);
    mouse.current.y.c = settle(mouse.current.y.c, mouse.current.y.t);
    scroll.current.delta.x.c = settle(scroll.current.delta.x.c, scroll.current.delta.x.t);
    scroll.current.delta.y.c = settle(scroll.current.delta.y.c, scroll.current.delta.y.t);
    for (const axis of ["x", "y"] as const) {
      if (Math.abs(scroll.current.target[axis] - scroll.current.current[axis]) < 0.05) scroll.current.current[axis] = scroll.current.target[axis];
    }

    const scrollX = scroll.current.current.x;
    const scrollY = scroll.current.current.y;
    const { width: worldW, height: worldH } = parentDimensions.current;
    const viewW = winW.current;
    const viewH = winH.current;
    const parallax = parallaxEnabled ? parallaxIntensity : 0;
    const margin = 200;
    const wrap = (min: number, range: number, v: number) => ((((v - min) % range) + range) % range) + min;

    for (const item of elementsRef.current) {
      // The world is wider and taller than the screen, so a card is only ever visible in one place.
      const x = wrap((viewW - item.width - worldW) / 2, worldW, item.x + scrollX);
      const y = wrap((viewH - item.height - worldH) / 2, worldH, item.y + scrollY);
      const visible = x > -item.width - margin && x < viewW + margin && y > -item.height - margin && y < viewH + margin;

      if (visible !== item.shown) {
        item.shown = visible;
        item.element.style.visibility = visible ? "visible" : "hidden";
      }
      if (!visible) continue;

      const px = 5 * scroll.current.delta.x.c * item.ease + (mouse.current.x.c - 0.5) * item.width * 0.6 * parallax;
      const py = 5 * scroll.current.delta.y.c * item.ease + (mouse.current.y.c - 0.5) * item.height * 0.6 * parallax;
      const transform = `translate3d(${(x + px).toFixed(1)}px, ${(y + py).toFixed(1)}px, 0)`;
      if (transform !== item.transform) item.element.style.transform = item.transform = transform;
    }

    scroll.current.last.x = scroll.current.current.x;
    scroll.current.last.y = scroll.current.current.y;
  };

  useEffect(() => {
    const animate = () => {
      render();
      rafId.current = requestAnimationFrame(animate);
    };
    rafId.current = requestAnimationFrame(animate);
    return () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-[100vw] h-[100vh] overflow-hidden touch-none ${className}`}
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        touchAction: 'none'
      }}
    >
      {children}
    </div>
  );
});
