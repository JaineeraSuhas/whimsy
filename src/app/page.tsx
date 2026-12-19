"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { motion, stagger, useAnimate, AnimatePresence } from "motion/react";
import UploadDropzone from '@/components/UploadDropzone';
import SpiralCanvas from '@/components/SpiralCanvas';
import Floating, { FloatingElement } from '@/components/ui/parallax-floating';
import { clearLibrary, forgetFaces, listPhotos, renamePerson } from '@/lib/db';
import type { Photo } from '@/lib/types';
import { useLibrary, useScanStatus } from '@/hooks/use-library';
import { cancelScan, scanFaces } from '@/lib/faces/pipeline';
import { fingerprint, lookUpPlace } from '@/lib/ingest';
import { migrateLegacyLibrary } from '@/lib/migrate';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings as AppSettings } from '@/lib/settings';
import Lightbox from '@/components/ui/Lightbox';
import { thumbnailUrl } from '@/lib/thumbnails';
import Link from 'next/link';
import { Grid, Users, Plus, Library, Circle, Sparkles, Waves, Dna, Cylinder, Settings, Palette, X, Snowflake } from 'lucide-react';
import { UploadSection } from '@/components/ui/upload-section';
import { SyncedAnimation } from '@/components/ui/SyncedAnimation';
import { RadialFaceSelector, type Person } from '@/components/ui/radial-face-selector';
import MobileBottomNav from '@/components/MobileBottomNav';
import InfiniteCanvasView from '@/components/InfiniteCanvasView';
import { CircleMenu } from '@/components/ui/circle-menu';
import { MenuContainer, MenuItem } from '@/components/ui/fluid-menu';
import { RevealCard } from '@/components/ui/reveal-card';


const exampleImages = [1, 8, 4, 2, 5, 6, 3, 7].map((n) => `/demo/${n}.jpeg`);

import type { FloatingHandle } from '@/components/ui/parallax-floating';
import { StandText } from '@/components/ui/StandText';

const HeroSection = ({ onEnter }: { onEnter: () => void }) => {
  const [scope, animate] = useAnimate();
  const floatingRef = useRef<FloatingHandle>(null);

  useEffect(() => {
    animate("img", { opacity: [0, 1] }, { duration: 0.5, delay: stagger(0.15) });
  }, [animate]);

  const handleEnter = async () => {
    if (floatingRef.current) {
      await floatingRef.current.requestAccess();
    }
    onEnter();
  };

  return (
    <div
      className="relative flex w-full h-[100dvh] md:h-screen justify-center items-center bg-black overflow-hidden"
      ref={scope}
    >
      {/* Center content — always on top */}
      <motion.div
        className="relative z-50 text-center flex flex-col items-center justify-center"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.88, delay: 1.5 }}
      >
        <div className="relative z-0 text-5xl md:text-7xl text-white font-bold italic tracking-tight">
          <StandText text="whimsy" />
        </div>
        <button
          onClick={handleEnter}
          className="relative z-10 mt-32 md:mt-16 flex items-center justify-center overflow-hidden rounded-full border border-white/10 bg-black/40 backdrop-blur-xl px-6 py-2.5 text-[10px] md:text-xs font-medium tracking-[0.2em] text-white/90 transition-all hover:bg-white hover:text-black md:hover:scale-105 active:scale-95 active:scale-95 uppercase shadow-[0_0_40px_rgba(255,255,255,0.1)]"
        >
          ENTER ARENA
        </button>
      </motion.div>

      {/* Floating background images — absolutely positioned behind text */}
      <div className="absolute inset-0 z-10 overflow-hidden pointer-events-none">
        <Floating ref={floatingRef} sensitivity={-1} easingFactor={0.02} className="w-full h-full">
        {/* Gallery 1 */}
        <FloatingElement depth={0.5} className="top-[8%] left-[11%]">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[0]}
            alt="Gallery 1"
            className="w-auto h-20 md:h-24 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        {/* Gallery 2 */}
        <FloatingElement depth={1} className="top-[10%] left-[32%]">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[1]}
            alt="Gallery 2"
            className="w-auto h-24 md:h-28 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        {/* Gallery 3 */}
        <FloatingElement depth={2} className="top-[2%] left-[53%]">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[2]}
            alt="Gallery 3"
            className="w-auto h-28 md:h-52 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        {/* Gallery 4 */}
        <FloatingElement depth={1} className="top-[25%] left-[40%] md:top-[0%] md:left-[83%]">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[3]}
            alt="Gallery 4"
            className="w-auto h-20 md:h-32 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        {/* Gallery 5 */}
        <FloatingElement depth={1.5} className="top-[40%] left-[2%]">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[4]}
            alt="Gallery 5"
            className="w-auto h-24 md:h-36 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        {/* Gallery 6 */}
        <FloatingElement depth={2} className="top-[70%] left-[77%]">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[7]}
            alt="Gallery 6"
            className="w-auto h-24 md:h-48 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        {/* Gallery 7 */}
        <FloatingElement depth={3} className="top-[73%] left-[15%]">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[5]}
            alt="Gallery 7"
            className="w-auto h-28 md:h-64 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        {/* Gallery 8 */}
        <FloatingElement depth={1} className="top-[55%] left-[65%] md:top-[80%] md:left-[50%] md:right-auto">
          <motion.img
            initial={{ opacity: 0 }}
            src={exampleImages[6]}
            alt="Gallery 8"
            className="w-auto h-20 md:h-32 object-contain hover:scale-105 active:scale-95 duration-200 cursor-pointer transition-transform rounded-lg shadow-xl"
          />
        </FloatingElement>

        </Floating>
      </div>
    </div>
  );
};

let migration: Promise<void> | null = null;

async function backfillPlaces() {
  for (const photo of await listPhotos()) {
    if (!loadSettings().placeNames) return;
    if (photo.gps && !photo.location) await lookUpPlace(photo.id, photo.gps);
  }
}

/** Keeps the same array while nothing visible has changed, so the canvas keeps its scroll position. */
function useStablePhotos(photos: Photo[]) {
  const key = photos.map((p) => `${p.id}:${p.location ?? ''}`).join('|');
  return useMemo(() => photos, [key]);
}

export default function Home() {
  const [showApp, setShowApp] = useState(false);
  const { photos, people, loaded, error } = useLibrary();
  const scan = useScanStatus();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [showDesignModal, setShowDesignModal] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'people'>('all');
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>([]);
  const [showPeopleModal, setShowPeopleModal] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'canvas' | 'snowfall' | 'sphere' | 'particles' | 'wave' | 'helix' | 'cylinder'>('canvas');
  const [showInitialUpload, setShowInitialUpload] = useState(false);
  const [globalSynced, setGlobalSynced] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [migrated, setMigrated] = useState(false);

  useEffect(() => {
    const saved = loadSettings();
    setSettings(saved);
    migration ??= listPhotos()
      .then((existing) => migrateLegacyLibrary(new Set(existing.map(fingerprint))))
      .catch((e) => console.warn('Could not import the old library', e));
    void migration.then(() => {
      setMigrated(true);
      if (saved.faces) void scanFaces();
      if (saved.placeNames) void backfillPlaces();
    });
  }, []);

  // An empty library opens on the upload screen. It stays until the "synced" animation has played.
  useEffect(() => {
    if (!migrated || !loaded || photos.length > 0) return;
    // Ask the database: the list on screen can lag behind photos just imported.
    void listPhotos().then((stored) => {
      if (stored.length === 0) setShowInitialUpload(true);
    });
  }, [migrated, loaded, photos.length]);

  const handleGlobalUploadComplete = useCallback(() => {
    setGlobalSynced(true);
    setTimeout(() => {
      setGlobalSynced(false);
      setShowInitialUpload(false);
    }, 2800);
  }, []);

  const matching = useMemo(() => {
    if (filterMode === 'all' || people.length === 0) return photos;
    const chosen = selectedPersonIds.length ? people.filter((p) => selectedPersonIds.includes(p.id)) : people;
    const ids = new Set(chosen.flatMap((p) => p.photoIds));
    return photos.filter((p) => ids.has(p.id));
  }, [filterMode, photos, people, selectedPersonIds]);
  const filteredPhotos = useStablePhotos(matching);
  const openPhoto = useCallback((photo: Photo) => setOpenId(photo.id), []);

  const wheel: Person[] = useMemo(
    () => people.map((p) => ({ id: p.id, name: p.name, thumbnailBlob: p.thumbnail, photoCount: p.photoIds.length })),
    [people],
  );

  const updateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };
  const setFaces = async (faces: boolean) => {
    updateSettings({ ...settings, faces });
    if (faces) return void scanFaces();
    setSelectedPersonIds([]);
    await cancelScan();
    await forgetFaces();
  };
  const setPlaceNames = (placeNames: boolean) => {
    updateSettings({ ...settings, placeNames });
    if (placeNames) void backfillPlaces();
  };

  const handleLibraryClick = () => {
    setFilterMode('all');
    setSelectedPersonIds([]);
    setShowPeopleModal(false);
    setShowDesignModal(false);
    setShowSettings(false);
  };

  const handleClearStorage = async () => {
    if (confirm('Are you sure you want to delete all photos? This cannot be undone.')) {
      await cancelScan();
      await clearLibrary();
      window.location.reload();
    }
  };

  // Text under the face wheel: progress, the switch to turn faces on, or the name of the chosen person.
  const chosen = selectedPersonIds.length === 1 ? people.find((p) => p.id === selectedPersonIds[0]) : undefined;
  const peopleExtras = (
    <div className="flex flex-col items-center gap-2 text-center text-xs text-white/60">
      {!settings.faces ? (
        <button onClick={() => void setFaces(true)} className="px-4 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white text-sm">
          Turn on face grouping
        </button>
      ) : scan.error ? (
        <button onClick={() => void scanFaces()} className="text-red-400 underline">{scan.error} Retry</button>
      ) : scan.running ? (
        <span aria-live="polite">{scan.total ? `Scanning photo ${Math.min(scan.done + 1, scan.total)} of ${scan.total}...` : 'Grouping faces...'}</span>
      ) : people.length === 0 ? (
        <span>No faces found in your photos yet.</span>
      ) : chosen ? (
        <input
          key={chosen.id}
          aria-label="Person's name"
          defaultValue={chosen.name}
          maxLength={40}
          onBlur={(e) => void renamePerson(chosen.id, e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="rounded-full bg-white/10 border border-white/10 text-center text-sm text-white"
        />
      ) : (
        <span>Tap a face to see their photos</span>
      )}
    </div>
  );
  const togglePerson = (id: string) =>
    setSelectedPersonIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  const settingRow = 'w-full py-4 rounded-2xl bg-white/5 border border-white/10 font-bold';

  if (!showApp) {
    return <HeroSection onEnter={() => setShowApp(true)} />;
  }

  if (!loaded || !migrated) return <main className="w-full h-screen bg-black" />;
  if (error) return <main role="alert" className="w-full h-screen flex items-center justify-center text-center">{error}</main>;

  return (
    <main className="relative w-full h-screen overflow-hidden bg-black text-white">
      <AnimatePresence mode="wait">
        {globalSynced ? (
          <motion.div
            key="synced"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
            className="absolute inset-0 bg-black z-[99999] flex items-center justify-center w-full h-full"
          >
            <SyncedAnimation />
          </motion.div>
        ) : showInitialUpload ? (
          <motion.div
            key="upload"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 z-0 bg-black"
          >
            <UploadSection 
              onUploadComplete={handleGlobalUploadComplete}
              onBack={() => setShowApp(false)}
              onProblems={setProblems}
            />
          </motion.div>
        ) : (
          <motion.div
            key="gallery"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8 }}
            className="absolute inset-0"
          >
            {/* Main View Area (Infinite Canvas or 3D Spatial layouts) */}
            <div className="absolute inset-0 z-0 bg-black">
              <AnimatePresence mode="wait">
                <motion.div
                  key={layoutMode}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.05 }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0"
                >
                  {layoutMode === 'canvas' ? (
                    <InfiniteCanvasView photos={filteredPhotos} onOpenPhoto={openPhoto} />
                  ) : (
                    <SpiralCanvas photos={filteredPhotos} layoutMode={layoutMode} isPaused={openId !== null} onOpen={openPhoto} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {photos.length > 0 && (
              <>
                {/* Desktop HUD / Controls Overlay - Left side, hidden on mobile */}
      <div className="hidden md:flex absolute left-8 top-1/2 -translate-y-1/2 z-40 flex-col gap-4 pointer-events-none">
        <div>
          <CircleMenu
            items={[
              {
                label: 'Canvas',
                icon: <Library size={16} className="text-white" />,
                onClick: () => setLayoutMode('canvas'),
                isActive: layoutMode === 'canvas'
              },
              {
                label: 'Snowfall',
                icon: <Snowflake size={16} className="text-white" />,
                onClick: () => setLayoutMode('snowfall'),
                isActive: layoutMode === 'snowfall'
              },
              {
                label: 'Sphere',
                icon: <Circle size={16} className="text-white" />,
                onClick: () => setLayoutMode('sphere'),
                isActive: layoutMode === 'sphere'
              },
              {
                label: 'Particles',
                icon: <Sparkles size={16} className="text-white" />,
                onClick: () => setLayoutMode('particles'),
                isActive: layoutMode === 'particles'
              },
              {
                label: 'Wave',
                icon: <Waves size={16} className="text-white" />,
                onClick: () => setLayoutMode('wave'),
                isActive: layoutMode === 'wave'
              },
              {
                label: 'Helix',
                icon: <Dna size={16} className="text-white" />,
                onClick: () => setLayoutMode('helix'),
                isActive: layoutMode === 'helix'
              },
              {
                label: 'Cylinder',
                icon: <Cylinder size={16} className="text-white" />,
                onClick: () => setLayoutMode('cylinder'),
                isActive: layoutMode === 'cylinder'
              },
            ]}
          />
        </div>
      </div>

      {/* Desktop Settings - Bottom Left, hidden on mobile */}
      <div className="hidden md:flex absolute bottom-24 left-8 z-40 flex-col gap-3 pointer-events-none">
        <button
          onClick={() => setShowSettings(true)}
          className="px-4 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white/80 text-sm hover:text-white transition-all pointer-events-auto flex items-center gap-2 backdrop-blur-xl shadow-2xl"
        >
          <Settings size={16} />
          <span>Settings</span>
        </button>
        <button
          onClick={() => (filterMode === 'people' ? handleLibraryClick() : setFilterMode('people'))}
          className="px-4 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white/80 text-sm hover:text-white transition-all pointer-events-auto flex items-center gap-2 backdrop-blur-xl shadow-2xl"
        >
          <Users size={16} />
          <span>People</span>
        </button>
      </div>

      {/* UI Overlay - Top Status Bar (iOS/macOS Style) */}
      <div className="absolute top-0 left-0 right-0 z-40 pointer-events-none">
        <div className="flex justify-between items-center px-6 py-4 md:px-8 md:py-6 bg-gradient-to-b from-black/80 to-transparent backdrop-blur-[2px]">
          {/* Left: Brand */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="pointer-events-auto"
          >
            <h1
              onClick={handleLibraryClick}
              className="text-2xl md:text-3xl font-bold tracking-tighter hover:opacity-70 transition-opacity cursor-pointer"
            >
              whimsy.
            </h1>
            <div className="flex items-center gap-2 mt-0.5 opacity-50">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[10px] md:text-xs font-medium uppercase tracking-widest">
                {filteredPhotos.length} Items
              </span>
            </div>
          </motion.div>

          {/* Right: Primary Actions */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="pointer-events-auto flex items-center gap-2"
          >
            <UploadDropzone
              mode="button"
              onUploadComplete={handleGlobalUploadComplete}
              onProblems={setProblems}
              className="h-10 w-10 md:w-auto md:px-5 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white transition-all flex items-center justify-center gap-2 backdrop-blur-xl shadow-2xl z-50"
            >
              <Plus className="w-5 h-5 md:w-4 md:h-4" />
              <span className="hidden md:inline text-sm font-semibold">Add Photos</span>
            </UploadDropzone>


          </motion.div>
        </div>
      </div>

      {/* Desktop Radial Face Selector - Floating Widget */}
      <div className="hidden md:block">
        {filterMode === 'people' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, x: 20 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.9, x: 20 }}
            className="absolute bottom-24 right-8 z-40 pointer-events-auto"
          >
            <div className="bg-black backdrop-blur-3xl rounded-[32px] p-6 shadow-2xl relative flex flex-col items-center gap-3">
              <RadialFaceSelector people={wheel} selectedPersonIds={selectedPersonIds} onSelectPerson={togglePerson} />
              {peopleExtras}
            </div>
          </motion.div>
        )}
      </div>

      {/* People Modal - Dedicated iOS Popup Interface for Mobile */}
      <AnimatePresence>
        {showPeopleModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black pointer-events-auto md:hidden"
          >
            {/* Minimalist Mobile People Surface - Just the faces */}
            <div className="flex-1 flex flex-col items-center justify-center gap-6">
              <RadialFaceSelector
                people={wheel}
                selectedPersonIds={selectedPersonIds}
                onSelectPerson={(id) => {
                  setSelectedPersonIds([id]);
                  setShowPeopleModal(false);
                }}
              />
              {peopleExtras}
            </div>

            <button
              onClick={() => setShowPeopleModal(false)}
              className="mt-12 px-12 py-4 rounded-full bg-white text-black font-extrabold text-sm shadow-2xl md:hover:scale-105 active:scale-95 transition-all mb-12"
            >
              DONE
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Design Modal - Fluid Layout Selector for Mobile */}
      <AnimatePresence>
        {showDesignModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex flex-col items-center justify-end pb-24 bg-black/60 backdrop-blur-md pointer-events-auto md:hidden"
            onClick={() => setShowDesignModal(false)}
          >
            <div className="relative pointer-events-auto" onClick={(e) => e.stopPropagation()}>
              <MenuContainer isExpanded={true} onToggle={() => setShowDesignModal(false)}>
                <MenuItem 
                  icon={
                    <div className="relative w-6 h-6">
                      <div className="absolute inset-0 transition-all duration-300 ease-in-out origin-center opacity-100 scale-100 rotate-0 [div[data-expanded=true]_&]:opacity-0 [div[data-expanded=true]_&]:scale-0 [div[data-expanded=true]_&]:rotate-180">
                        <Palette size={24} strokeWidth={1.5} />
                      </div>
                      <div className="absolute inset-0 transition-all duration-300 ease-in-out origin-center opacity-0 scale-0 -rotate-180 [div[data-expanded=true]_&]:opacity-100 [div[data-expanded=true]_&]:scale-100 [div[data-expanded=true]_&]:rotate-0">
                        <X size={24} strokeWidth={1.5} />
                      </div>
                    </div>
                  } 
                />
                {[
                  { id: 'canvas', icon: <Library size={18} /> },
                  { id: 'snowfall', icon: <Snowflake size={18} /> },
                  { id: 'sphere', icon: <Circle size={18} /> },
                  { id: 'particles', icon: <Sparkles size={18} /> },
                  { id: 'wave', icon: <Waves size={18} /> },
                  { id: 'helix', icon: <Dna size={18} /> },
                  { id: 'cylinder', icon: <Cylinder size={18} /> }
                ].map((m) => (
                  <MenuItem 
                    key={m.id} 
                    isActive={layoutMode === m.id}
                    onClick={() => {
                        setLayoutMode(m.id as any);
                        setShowDesignModal(false);
                    }}
                    icon={m.icon}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-widest absolute top-1/2 left-14 -translate-y-1/2 text-white bg-black/50 backdrop-blur-md border border-white/10 px-3 py-1 rounded-full whitespace-nowrap shadow-xl">
                        {m.id}
                    </span>
                  </MenuItem>
                ))}
              </MenuContainer>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Modal Placeholder */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0, scale: 1.1 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/90 backdrop-blur-3xl pointer-events-auto p-12 text-center"
          >
            <h2 className="text-3xl font-bold mb-8">Settings</h2>
            <div className="w-full max-w-sm space-y-4">
              <button
                onClick={handleClearStorage}
                className="w-full py-4 rounded-2xl bg-red-500/20 text-red-500 border border-red-500/30 font-bold"
              >
                Reset Library
              </button>
              <button role="switch" aria-checked={settings.faces} onClick={() => void setFaces(!settings.faces)} className={settingRow}>
                Face Grouping: {settings.faces ? 'On' : 'Off'}
              </button>
              <button role="switch" aria-checked={settings.placeNames} onClick={() => setPlaceNames(!settings.placeNames)} className={settingRow}>
                Place Names: {settings.placeNames ? 'On' : 'Off'}
              </button>
              <p className="text-xs opacity-50">
                Faces are analysed on this device. Place names send the approximate photo position to OpenStreetMap.{' '}
                <Link href="/privacy" className="underline">Privacy</Link>
              </p>
              <div className="py-4 px-6 rounded-2xl bg-white/5 border border-white/10 text-xs opacity-50">
                Version {process.env.NEXT_PUBLIC_APP_VERSION} • iOS Edition
              </div>
            </div>
            <button
              onClick={() => setShowSettings(false)}
              className="mt-12 text-white/50 hover:text-white font-medium"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>


      {/* Mobile Bottom Navigation - Higher z-index but below Modals */}
      <MobileBottomNav
        filterMode={filterMode}
        showDesign={showDesignModal}
        onFilterChange={(mode) => {
          if (mode === 'people') {
            setFilterMode('people');
            setShowPeopleModal(true);
            setShowDesignModal(false);
            setShowSettings(false);
          } else {
            handleLibraryClick();
          }
        }}
        onDesignClick={() => {
          setShowDesignModal(!showDesignModal);
          setShowPeopleModal(false);
          setShowSettings(false);
        }}
        onSettingsClick={() => {
          setShowSettings(true);
          setShowPeopleModal(false);
          setShowDesignModal(false);
        }}
        onLayoutClick={() => { }}
      />
      
      {/* Upper Layer Reveal Card (Bottom Right) */}
      <div className="fixed bottom-24 right-4 md:bottom-8 md:right-8 z-[9999] pointer-events-auto">
        <RevealCard />
      </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {openId && (() => {
        const index = filteredPhotos.findIndex((p) => p.id === openId);
        const photo = filteredPhotos[index];
        if (!photo) return null;
        return (
          <Lightbox
            photo={photo}
            imageUrl={thumbnailUrl(photo)}
            onClose={() => setOpenId(null)}
            onNext={index < filteredPhotos.length - 1 ? () => setOpenId(filteredPhotos[index + 1].id) : undefined}
            onPrev={index > 0 ? () => setOpenId(filteredPhotos[index - 1].id) : undefined}
          />
        );
      })()}

      {problems.length > 0 && (
        <div role="alert" className="fixed left-1/2 -translate-x-1/2 top-24 z-[100000] w-[90vw] max-w-md rounded-2xl bg-black/90 border border-white/10 text-sm text-center" style={{ padding: 16 }}>
          {problems.map((problem) => <p key={problem}>{problem}</p>)}
          <button onClick={() => setProblems([])} className="underline">Dismiss</button>
        </div>
      )}
    </main>
  );
}
