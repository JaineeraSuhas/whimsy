"use client";

import { useState } from "react";
import { useBlobUrl } from "@/hooks/use-blob-url";
import { useScanStatus } from "@/hooks/use-library";
import { renamePerson } from "@/lib/db";
import { scanFaces } from "@/lib/faces/pipeline";
import type { Person } from "@/lib/types";

interface Props {
  people: Person[];
  enabled: boolean;
  selected: string[];
  onEnable: () => void;
  onToggle: (id: string) => void;
}

function PersonTile({ person, selected, onToggle }: { person: Person; selected: boolean; onToggle: () => void }) {
  const url = useBlobUrl(person.thumbnail, `${person.id}-${person.thumbnail.size}`);
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft !== null && draft.trim() !== person.name) void renamePerson(person.id, draft);
    setDraft(null);
  };
  return (
    <li className="flex w-24 flex-col items-center gap-1">
      <button
        onClick={onToggle}
        aria-pressed={selected}
        aria-label={`Show photos of ${person.name}`}
        className={`h-20 w-20 rounded-full border-2 bg-neutral-800 bg-cover bg-center ${selected ? "border-white" : "border-white/20 hover:border-white/60"}`}
        style={{ backgroundImage: url ? `url(${url})` : undefined }}
      />
      <input
        aria-label="Person's name"
        value={draft ?? person.name}
        maxLength={40}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="w-full rounded bg-transparent text-center text-sm text-white hover:bg-white/10 focus:bg-white/10"
      />
      <span className="text-[10px] text-white/50">
        {person.photoIds.length} photo{person.photoIds.length === 1 ? "" : "s"}
      </span>
    </li>
  );
}

export function PeoplePanel({ people, enabled, selected, onEnable, onToggle }: Props) {
  const scan = useScanStatus();

  if (!enabled) {
    return (
      <div className="space-y-4 text-sm text-white/70">
        <p>
          Group your photos by the people in them. Faces are analysed on this device; images and face data are not sent
          anywhere. The first run downloads about 12 MB of models from this site.
        </p>
        <button onClick={onEnable} className="rounded-full bg-white px-6 py-3 text-sm font-bold text-black">
          Turn on face grouping
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-sm text-white/70">
      {scan.running && (
        <p aria-live="polite">
          {scan.total ? `Scanning photo ${Math.min(scan.done + 1, scan.total)} of ${scan.total}…` : "Grouping faces…"}
        </p>
      )}
      {scan.error && (
        <p role="alert" className="text-red-400">
          {scan.error} <button onClick={() => void scanFaces()} className="underline">Retry</button>
        </p>
      )}
      {!scan.running && !scan.error && people.length === 0 && <p>No faces found in your photos yet.</p>}
      <ul className="flex flex-wrap justify-center gap-4">
        {people.map((person) => (
          <PersonTile key={person.id} person={person} selected={selected.includes(person.id)} onToggle={() => onToggle(person.id)} />
        ))}
      </ul>
      {people.length > 0 && <p className="text-xs text-white/40">Grouping is automatic and can be wrong. Tap a name to change it.</p>}
    </div>
  );
}
