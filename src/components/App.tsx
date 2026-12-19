"use client";

import { Circle, Cylinder, Dna, LayoutGrid, Library, Settings as SettingsIcon, Snowflake, Sparkles, Users, Waves } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Hero } from "./Hero";
import { Lightbox } from "./Lightbox";
import { UploadControl } from "./UploadControl";
import { UploadScreen } from "./UploadScreen";
import { CanvasView } from "./gallery/CanvasView";
import { PeoplePanel } from "./gallery/PeoplePanel";
import { SettingsPanel } from "./gallery/SettingsPanel";
import { Sheet } from "./gallery/Sheet";
import { RevealCard } from "./ui/reveal-card";
import { SyncedAnimation } from "./ui/SyncedAnimation";
import { useLibrary } from "@/hooks/use-library";
import { useUploader } from "@/hooks/use-uploader";
import { clearLibrary, forgetFaces, listPhotos } from "@/lib/db";
import { cancelScan, scanFaces } from "@/lib/faces/pipeline";
import { fingerprint, lookUpPlace } from "@/lib/ingest";
import type { LayoutMode } from "@/lib/layout/spatial";
import { migrateLegacyLibrary } from "@/lib/migrate";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "@/lib/settings";

// three.js is only downloaded when a 3D layout is opened.
const SpatialView = dynamic(() => import("./gallery/SpatialView"), { ssr: false });

const LAYOUTS = [
  { id: "canvas", label: "Canvas", Icon: LayoutGrid },
  { id: "snowfall", label: "Snowfall", Icon: Snowflake },
  { id: "sphere", label: "Sphere", Icon: Circle },
  { id: "particles", label: "Particles", Icon: Sparkles },
  { id: "wave", label: "Wave", Icon: Waves },
  { id: "helix", label: "Helix", Icon: Dna },
  { id: "cylinder", label: "Cylinder", Icon: Cylinder },
] as const;

type Panel = "layouts" | "people" | "settings" | null;

let migration: Promise<void> | null = null;

async function backfillPlaces() {
  for (const photo of await listPhotos()) {
    if (!loadSettings().placeNames) return; // Turned off while we were working.
    if (photo.gps && !photo.location) await lookUpPlace(photo.id, photo.gps);
  }
}

export function App() {
  const { photos, people, loaded, error } = useLibrary();
  const [entered, setEntered] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [layout, setLayout] = useState<LayoutMode>("canvas");
  const [panel, setPanel] = useState<Panel>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    const saved = loadSettings();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is unavailable during prerender
    setSettings(saved);
    migration ??= listPhotos()
      .then((existing) => migrateLegacyLibrary(new Set(existing.map(fingerprint))))
      .catch((e) => console.warn("Could not import the old library", e));
    // Resume work that a closed tab interrupted.
    void migration.then(() => {
      if (saved.faces) void scanFaces();
      if (saved.placeNames) void backfillPlaces();
    });
  }, []);

  const onAdded = useCallback(() => setCelebrating(true), []);
  useEffect(() => {
    if (!celebrating) return;
    const timer = setTimeout(() => setCelebrating(false), 2200);
    return () => clearTimeout(timer);
  }, [celebrating]);

  const { state: upload, upload: addFiles, dismiss } = useUploader(settings, onAdded);

  const update = (next: Settings) => {
    setSettings(next);
    saveSettings(next);
  };
  const setFaces = async (faces: boolean) => {
    update({ ...settings, faces });
    if (faces) return void scanFaces();
    setSelected([]);
    await cancelScan();
    await forgetFaces();
  };
  const setPlaceNames = (placeNames: boolean) => {
    update({ ...settings, placeNames });
    if (placeNames) void backfillPlaces();
  };
  const reset = async () => {
    if (!confirm("Delete every photo from this browser? This cannot be undone.")) return;
    await cancelScan();
    await clearLibrary();
    setSelected([]);
    setPanel(null);
  };

  const activePeople = useMemo(() => people.filter((p) => selected.includes(p.id)), [people, selected]);
  const visible = useMemo(() => {
    if (activePeople.length === 0) return photos;
    const ids = new Set(activePeople.flatMap((p) => p.photoIds));
    return photos.filter((p) => ids.has(p.id));
  }, [photos, activePeople]);

  if (!entered) return <Hero onEnter={() => setEntered(true)} />;
  if (!loaded) return <main className="flex h-dvh items-center justify-center text-white/60">Opening your library…</main>;
  if (error) return <main role="alert" className="flex h-dvh items-center justify-center p-8 text-center text-white/80">{error}</main>;

  const notices = upload.problems.length > 0 && (
    <div role="alert" className="fixed left-1/2 top-20 z-50 w-[min(92vw,28rem)] -translate-x-1/2 rounded-2xl border border-orange-500/40 bg-neutral-950 p-4 text-sm text-white">
      <ul className="max-h-40 overflow-auto">
        {upload.problems.map((problem, i) => <li key={i}>{problem}</li>)}
      </ul>
      <button onClick={dismiss} className="mt-2 underline">Dismiss</button>
    </div>
  );

  const celebration = (
    <AnimatePresence>
      {celebrating && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-black">
          <SyncedAnimation />
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (photos.length === 0) {
    return (
      <>
        <UploadScreen state={upload} onFiles={addFiles} onBack={() => setEntered(false)} />
        {notices}
        {celebration}
      </>
    );
  }

  const dock = [
    { label: "Library", Icon: Library, active: panel === null && activePeople.length === 0, onClick: () => { setSelected([]); setPanel(null); } },
    { label: "People", Icon: Users, active: panel === "people" || activePeople.length > 0, onClick: () => setPanel("people") },
    { label: "Layouts", Icon: LayoutGrid, active: panel === "layouts", onClick: () => setPanel("layouts") },
    { label: "Settings", Icon: SettingsIcon, active: panel === "settings", onClick: () => setPanel("settings") },
  ];

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-black text-white">
      <div className="absolute inset-0">
        {layout === "canvas" ? (
          <CanvasView photos={visible} onOpen={setOpenId} />
        ) : (
          <SpatialView key={layout} photos={visible} mode={layout} paused={openId !== null || upload.busy} onOpen={setOpenId} />
        )}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-6 py-4 md:px-8">
        <div className="pointer-events-auto">
          <h1 className="text-2xl font-bold tracking-tighter md:text-3xl">
            <button onClick={() => setEntered(false)}>whimsy.</button>
          </h1>
          <p className="text-[10px] uppercase tracking-widest text-white/50">
            {visible.length} photo{visible.length === 1 ? "" : "s"}
            {layout !== "canvas" && visible.length > 300 && " · showing 300 in 3D"}
          </p>
        </div>
        <div className="pointer-events-auto">
          <UploadControl compact state={upload} onFiles={addFiles} />
        </div>
      </header>

      <nav aria-label="Main" className="absolute bottom-6 left-1/2 z-40 flex -translate-x-1/2 gap-1 rounded-full border border-white/10 bg-black/60 p-1.5 backdrop-blur-xl">
        {dock.map(({ label, Icon, active, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            aria-current={active || undefined}
            className={`flex w-16 flex-col items-center rounded-full py-1.5 text-[10px] hover:bg-white/20 ${active ? "bg-white/15" : ""}`}
          >
            <Icon aria-hidden className="h-5 w-5" />
            {label}
          </button>
        ))}
      </nav>

      <div className="absolute bottom-24 right-4 z-30 md:bottom-8 md:right-8">
        <RevealCard />
      </div>

      {panel === "layouts" && (
        <Sheet title="Layouts" onClose={() => setPanel(null)}>
          <div className="grid grid-cols-3 gap-3">
            {LAYOUTS.map(({ id, label, Icon }) => (
              <button
                key={id}
                aria-pressed={layout === id}
                onClick={() => { setLayout(id); setPanel(null); }}
                className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs ${layout === id ? "border-white bg-white/15" : "border-white/10 hover:bg-white/10"}`}
              >
                <Icon aria-hidden className="h-5 w-5" />
                {label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {panel === "people" && (
        <Sheet title="People" onClose={() => setPanel(null)}>
          <PeoplePanel
            people={people}
            enabled={settings.faces}
            selected={selected}
            onEnable={() => void setFaces(true)}
            onToggle={(id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
          />
        </Sheet>
      )}
      {panel === "settings" && (
        <Sheet title="Settings" onClose={() => setPanel(null)}>
          <SettingsPanel settings={settings} onPlaceNames={setPlaceNames} onFaces={(on) => void setFaces(on)} onReset={() => void reset()} />
        </Sheet>
      )}

      {openId && <Lightbox photos={visible} photoId={openId} onChange={setOpenId} />}
      {notices}
      {celebration}
    </main>
  );
}
