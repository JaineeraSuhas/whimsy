"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { useRef } from "react";
import Floating, { FloatingElement, type FloatingHandle } from "@/components/ui/parallax-floating";
import { StandText } from "@/components/ui/StandText";

const TILES = [
  { depth: 0.5, position: "top-[8%] left-[11%]", size: "h-20 md:h-24" },
  { depth: 1, position: "top-[10%] left-[32%]", size: "h-24 md:h-28" },
  { depth: 2, position: "top-[2%] left-[53%]", size: "h-28 md:h-52" },
  { depth: 1, position: "top-[25%] left-[70%] md:top-[0%] md:left-[83%]", size: "h-20 md:h-32" },
  { depth: 1.5, position: "top-[40%] left-[2%]", size: "h-24 md:h-36" },
  { depth: 2, position: "top-[70%] left-[77%]", size: "h-24 md:h-48" },
  { depth: 3, position: "top-[73%] left-[15%]", size: "h-28 md:h-64" },
  { depth: 1, position: "top-[82%] left-[50%]", size: "h-20 md:h-32" },
];

export function Hero({ onEnter }: { onEnter: () => void }) {
  const floating = useRef<FloatingHandle>(null);

  const enter = async () => {
    await floating.current?.requestAccess(); // iOS only grants motion access from a tap.
    onEnter();
  };

  return (
    <main className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-black">
      <motion.div
        className="relative z-50 flex flex-col items-center text-center"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.6 }}
      >
        <h1 aria-label="whimsy" className="text-5xl font-bold italic tracking-tight text-white md:text-7xl">
          <StandText text="whimsy" />
        </h1>
        <p className="mt-4 max-w-xs text-sm text-white/60">Your photos, rearranged. Stored on your device.</p>
        <button
          onClick={enter}
          className="mt-24 rounded-full border border-white/10 bg-black/40 px-6 py-2.5 text-xs font-medium uppercase tracking-[0.2em] text-white/90 shadow-[0_0_40px_rgba(255,255,255,0.1)] backdrop-blur-xl transition hover:bg-white hover:text-black active:scale-95 md:mt-16"
        >
          Enter arena
        </button>
      </motion.div>

      <div aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        <Floating ref={floating} sensitivity={-1} easingFactor={0.02} className="h-full w-full">
          {TILES.map((tile, i) => (
            <FloatingElement key={i} depth={tile.depth} className={tile.position}>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.12 }}>
                <Image
                  src={`/demo/${i + 1}.jpeg`}
                  alt=""
                  width={400}
                  height={400}
                  sizes="256px"
                  priority
                  className={`w-auto rounded-lg object-contain shadow-xl ${tile.size}`}
                />
              </motion.div>
            </FloatingElement>
          ))}
        </Floating>
      </div>
    </main>
  );
}
