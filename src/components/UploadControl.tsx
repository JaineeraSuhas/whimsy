"use client";

import { useDropzone } from "react-dropzone";
import type { UploadState } from "@/hooks/use-uploader";

const ACCEPT = { "image/*": [".heic", ".heif", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"] };

interface Props {
  state: UploadState;
  onFiles: (files: File[]) => void;
  compact?: boolean;
}

export function UploadControl({ state, onFiles, compact }: Props) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: ACCEPT,
    disabled: state.busy,
    // Rejected files are passed on too, so the user is told why they failed.
    onDrop: (accepted, rejected) => onFiles([...accepted, ...rejected.map((r) => r.file as File)]),
    useFsAccessApi: false,
  });
  const percent = state.total ? Math.round((state.done / state.total) * 100) : 0;

  if (compact) {
    return (
      <div
        {...getRootProps({ role: "button", "aria-label": "Add photos" })}
        className="flex h-10 cursor-pointer items-center rounded-full border border-white/10 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-xl hover:bg-white/20"
      >
        <input {...getInputProps()} />
        {state.busy ? `Adding ${percent}%` : "Add photos"}
      </div>
    );
  }

  return (
    <div
      {...getRootProps({ role: "button" })}
      className={`flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
        isDragActive ? "border-orange-500 bg-orange-500/10" : "border-neutral-700 hover:border-neutral-500"
      }`}
    >
      <input {...getInputProps()} />
      {state.busy ? (
        <p aria-live="polite" className="text-neutral-300">Adding photos… {percent}%</p>
      ) : (
        <>
          <p className="text-lg font-medium text-white">{isDragActive ? "Drop photos here" : "Drag & drop photos"}</p>
          <p className="mt-1 text-sm text-neutral-500">or click to select files (JPEG, PNG, WebP, HEIC, up to 50 MB each)</p>
        </>
      )}
    </div>
  );
}
