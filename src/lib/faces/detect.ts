import { newId } from "../id";
import type { Face } from "../types";
import type { Request, Response } from "./worker";

let worker: Worker | null = null;
let next = 0;
const waiting = new Map<number, { resolve: (r: Response) => void; reject: (e: Error) => void }>();

function ask(image?: Blob) {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url));
    worker.onmessage = ({ data }: MessageEvent<Response>) => {
      const request = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) request?.reject(new Error(data.error));
      else request?.resolve(data);
    };
    worker.onerror = (event) => {
      waiting.forEach((r) => r.reject(new Error(event.message || "Face worker failed")));
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return new Promise<Response>((resolve, reject) => {
    const id = next++;
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ id, image } satisfies Request);
  });
}

/** Downloads the models on first use. */
export const loadFaceModels = () => ask();

export async function detectFaces(image: Blob): Promise<Face[]> {
  const { faces = [] } = await ask(image);
  return faces.map((face) => ({ id: newId(), ...face }));
}
