"use client";

import Link from "next/link";
import { UploadControl } from "./UploadControl";
import type { UploadState } from "@/hooks/use-uploader";

const COLORS = ["#ff4d00", "#9d00ff", "#00b8cc", "#ffb703", "#e5386d", "#3a86ff", "#38b000", "#8338ec", "#fb5607"];

/** A slowly turning globe of colour discs behind the drop zone. */
function Globe() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="flex h-full w-full items-center justify-center" style={{ perspective: 1200 }}>
        <div className="globe relative h-48 w-48" style={{ transformStyle: "preserve-3d" }}>
          {[0, 45, 90, 135].flatMap((y) =>
            COLORS.map((color, i) => (
              <div
                key={`${y}-${i}`}
                className="absolute inset-0 rounded-full border border-white/10 opacity-40"
                style={{
                  background: `radial-gradient(circle at 30% 30%, ${color}, #000 75%)`,
                  transform: `rotateY(${y}deg) rotateX(${i * 40}deg) translateZ(450px)`,
                }}
              />
            )),
          )}
        </div>
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-black via-transparent to-black" />
    </div>
  );
}

interface Props {
  state: UploadState;
  onFiles: (files: File[]) => void;
  onBack: () => void;
}

export function UploadScreen({ state, onFiles, onBack }: Props) {
  return (
    <main className="relative flex h-dvh w-full flex-col items-center justify-center overflow-hidden bg-black px-4">
      <Globe />
      <button onClick={onBack} className="absolute left-6 top-4 z-10 text-2xl font-bold tracking-tighter text-white hover:opacity-70 md:left-8 md:top-6">
        whimsy.
      </button>
      <div className="relative z-10 flex w-full max-w-xl flex-col items-center gap-8 text-center">
        <h2 className="text-4xl font-bold leading-tight tracking-tight text-neutral-500 md:text-6xl">
          <span className="text-white">Your</span> visual journey starts <span className="text-white">right here.</span>
        </h2>
        <div className="w-full rounded-3xl border border-white/10 bg-black/40 p-3 shadow-2xl backdrop-blur-md">
          <UploadControl state={state} onFiles={onFiles} />
        </div>
        <p className="text-sm text-white/50">
          Photos are stored in this browser and are not uploaded to a server. <Link href="/privacy" className="underline">Privacy</Link>
        </p>
      </div>
    </main>
  );
}
