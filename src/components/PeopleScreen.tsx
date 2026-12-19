'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, X } from 'lucide-react';
import ContributorsWall from '@/components/ui/contributors-section';
import { useScanStatus } from '@/hooks/use-library';
import { renamePerson } from '@/lib/db';
import { suggestPairs } from '@/lib/faces/cluster';
import { keepApart, mergePeople, scanFaces } from '@/lib/faces/pipeline';
import { thumbnailUrl } from '@/lib/thumbnails';
import type { Person, Photo } from '@/lib/types';

interface Props {
  people: Person[];
  photos: Photo[];
  facesOn: boolean;
  onEnableFaces: () => void;
  onOpenPhoto: (photo: Photo, list: Photo[]) => void;
  onShowOnCanvas: (personId: string) => void;
  onClose: () => void;
}

const pill = 'rounded-full border border-white/10 bg-white/10 px-5 py-2.5 text-sm text-white hover:bg-white/20';

/** One object URL per face picture, released when the pictures change. */
function useFaceUrls(people: Person[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const next = Object.fromEntries(people.map((p) => [p.id, URL.createObjectURL(p.thumbnail)]));
    setUrls(next);
    // The old pictures stay on screen until the next render, so release them a little later.
    return () => void setTimeout(() => Object.values(next).forEach((url) => URL.revokeObjectURL(url)), 5000);
  }, [people]);
  return urls;
}

export function PeopleScreen({ people, photos, facesOn, onEnableFaces, onOpenPhoto, onShowOnCanvas, onClose }: Props) {
  const scan = useScanStatus();
  const urls = useFaceUrls(people);
  const [openId, setOpenId] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const [showOnce, setShowOnce] = useState(false);
  const person = people.find((p) => p.id === openId);
  const [answering, setAnswering] = useState(false);

  // The closest pair the grouping was not sure enough about to merge by itself.
  const question = useMemo(() => {
    const faces = new Map(photos.flatMap((photo) => (photo.faces ?? []).map((f) => [f.id, { ...f, photoId: photo.id }] as const)));
    const [best] = suggestPairs(people.map((p) => ({ id: p.id, faces: p.faceIds.flatMap((id) => faces.get(id) ?? []) })));
    if (!best) return undefined;
    return { first: people.find((p) => p.id === best.first)!, second: people.find((p) => p.id === best.second)! };
  }, [people, photos]);

  const answer = async (same: boolean) => {
    if (!question) return;
    setAnswering(true);
    try {
      // The larger group comes first in the list, so its name is the one kept.
      await (same ? mergePeople(question.first.id, question.second.id) : keepApart(question.first.id, question.second.id));
    } finally {
      setAnswering(false);
    }
  };

  const frequent = people.filter((p) => p.photoIds.length > 1);
  const once = people.length - frequent.length;
  const listed = showOnce || frequent.length === 0 ? people : frequent;
  const wall = useMemo(
    () => listed.filter((p) => urls[p.id]).map((p) => ({ id: p.id, username: p.name, avatarUrl: urls[p.id] })),
    [listed, urls],
  );
  const mine = useMemo(() => (person ? photos.filter((photo) => person.photoIds.includes(photo.id)) : []), [person, photos]);

  const open = (id: string | null) => {
    setMerging(false);
    setOpenId(id);
  };

  return (
    <motion.div
      role="dialog"
      aria-label="People"
      data-spacing
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      className="dark fixed inset-0 z-[9999] overflow-y-auto bg-[#0a0a0a] text-white"
    >
      <div className="sticky top-0 z-40 flex items-center justify-between px-6 py-4">
        {person ? (
          <button onClick={() => open(null)} className={`${pill} flex items-center gap-2`}>
            <ArrowLeft size={16} /> Everyone
          </button>
        ) : (
          <span />
        )}
        <button onClick={onClose} aria-label="Close people" className={pill}>
          <X size={18} />
        </button>
      </div>

      <div className="mx-auto max-w-5xl px-6 text-center text-sm text-white/60" aria-live="polite">
        {scan.running && (
          <p>
            {scan.loading
              ? 'Getting the face models (about 50 MB, first time only)...'
              : scan.total
                ? `Scanning photo ${Math.min(scan.done + 1, scan.total)} of ${scan.total}...`
                : 'Grouping faces...'}
          </p>
        )}
        {scan.error && (
          <button onClick={() => void scanFaces()} className="text-red-400 underline">
            {scan.error} Retry
          </button>
        )}
      </div>

      {!facesOn ? (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-5 px-6 py-24 text-center">
          <h2 className="text-2xl font-bold">People</h2>
          <p className="text-sm text-white/60">
            Group your photos by who is in them. Faces are analysed on this device and never uploaded. The first run
            downloads about 50 MB.
          </p>
          <button onClick={onEnableFaces} className="rounded-full bg-white px-6 py-3 text-sm font-bold text-black">
            Turn on face grouping
          </button>
        </div>
      ) : person ? (
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-5 px-6 pb-24">
          {urls[person.id] && <img src={urls[person.id]} alt="" className="h-28 w-28 rounded-full border-2 border-white/30 object-cover" />}
          <input
            key={`${person.id}-${person.name}`}
            aria-label="Person's name"
            defaultValue={person.name}
            maxLength={40}
            onBlur={(e) => void renamePerson(person.id, e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="w-64 rounded-full bg-transparent py-1 text-center text-2xl font-bold hover:bg-white/10 focus:bg-white/10"
          />
          <p className="text-sm text-white/50">
            {mine.length} photo{mine.length === 1 ? '' : 's'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button onClick={() => onShowOnCanvas(person.id)} className={pill}>Show on canvas</button>
            {people.length > 1 && (
              <button onClick={() => setMerging((m) => !m)} aria-expanded={merging} className={pill}>
                Same person as...
              </button>
            )}
          </div>

          {merging && (
            <div className="w-full rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
              <p className="mb-3 text-xs text-white/50">Tap another face of {person.name} to combine them.</p>
              <div className="flex flex-wrap justify-center gap-3">
                {people.filter((p) => p.id !== person.id).map((other) => (
                  <button
                    key={other.id}
                    aria-label={`Merge with ${other.name}`}
                    title={other.name}
                    onClick={() => {
                      setMerging(false);
                      void mergePeople(person.id, other.id);
                    }}
                    className="h-16 w-16 overflow-hidden rounded-full border border-white/20 hover:border-white"
                  >
                    {urls[other.id] && <img src={urls[other.id]} alt="" className="h-full w-full object-cover" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {mine.map((photo) => (
              <button
                key={photo.id}
                aria-label={`Open ${photo.name}`}
                onClick={() => onOpenPhoto(photo, mine)}
                className="aspect-square overflow-hidden rounded-md bg-[#111]"
              >
                <img src={thumbnailUrl(photo)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform hover:scale-105" />
              </button>
            ))}
          </div>
        </div>
      ) : people.length === 0 ? (
        <p className="py-24 text-center text-sm text-white/50">{scan.running || scan.error ? '' : 'No faces found in your photos yet.'}</p>
      ) : (
        <>
          {question && !scan.running && (
            <section aria-label="Same person?" className="mx-auto mt-2 flex w-[min(92vw,24rem)] flex-col items-center gap-3 rounded-3xl border border-white/10 bg-white/5 p-4">
              <h3 className="font-semibold">Same person?</h3>
              <div className="flex gap-4">
                {[question.first, question.second].map((p) => (
                  <figure key={p.id} className="flex flex-col items-center gap-1">
                    {urls[p.id] && <img src={urls[p.id]} alt={p.name} className="h-20 w-20 rounded-full border border-white/20 object-cover" />}
                    <figcaption className="text-xs text-white/60">{p.name}</figcaption>
                  </figure>
                ))}
              </div>
              <div className="flex gap-3">
                <button disabled={answering} onClick={() => void answer(true)} className="rounded-full bg-white px-6 py-2 text-sm font-bold text-black disabled:opacity-50">Yes</button>
                <button disabled={answering} onClick={() => void answer(false)} className={`${pill} disabled:opacity-50`}>No</button>
              </div>
            </section>
          )}
          <ContributorsWall
            title="People"
            subtitle={`${listed.length} ${listed.length === 1 ? 'person' : 'people'} in your photos. Tap a face to see their photos.`}
            contributors={wall}
            columns={16}
            minTileSize={72}
            height="55vh"
            onSelect={(c) => open(c.id!)}
          />
          {once > 0 && frequent.length > 0 && (
            <div className="flex justify-center pb-10">
              <button onClick={() => setShowOnce((s) => !s)} className={pill}>
                {showOnce ? 'Hide people seen once' : `Show ${once} seen once`}
              </button>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
