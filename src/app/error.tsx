"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-white/60">Your photos are still stored in this browser.</p>
      <button onClick={reset} className="rounded-full bg-white px-6 py-3 font-bold text-black">Try again</button>
    </main>
  );
}
