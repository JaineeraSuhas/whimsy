"use client";

import Link from "next/link";
import type { Settings } from "@/lib/settings";

function Toggle({ label, detail, checked, onChange }: { label: string; detail: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 text-left">
      <span>
        <span className="block font-semibold text-white">{label}</span>
        <span className="block text-xs text-white/50">{detail}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-5 w-5 accent-orange-500"
      />
    </label>
  );
}

interface Props {
  settings: Settings;
  onPlaceNames: (on: boolean) => void;
  onFaces: (on: boolean) => void;
  onReset: () => void;
}

export function SettingsPanel({ settings, onPlaceNames, onFaces, onReset }: Props) {
  return (
    <div className="space-y-3">
      <Toggle
        label="Place names"
        detail="Sends each photo's approximate GPS position (about 1 km) to OpenStreetMap to get a town name. Off by default."
        checked={settings.placeNames}
        onChange={onPlaceNames}
      />
      <Toggle
        label="Face grouping"
        detail="Analyses faces on this device. Turning it off deletes all face data."
        checked={settings.faces}
        onChange={onFaces}
      />
      <button onClick={onReset} className="w-full rounded-2xl border border-red-500/30 bg-red-500/20 py-4 font-bold text-red-400">
        Reset library
      </button>
      <p className="text-center text-xs text-white/40">
        <Link href="/privacy" className="underline">Privacy</Link> · Version {process.env.NEXT_PUBLIC_APP_VERSION}
      </p>
    </div>
  );
}
