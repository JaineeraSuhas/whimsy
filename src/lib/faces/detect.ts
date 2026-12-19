import type * as FaceApi from "@vladmandic/face-api";
import { fitWithin } from "../ingest";
import { newId } from "../id";
import type { Face } from "../types";

const MODEL_PATH = "/models";
let loading: Promise<typeof FaceApi> | null = null;

/**
 * Left alone, the library can pick its WASM engine, which this site does not set up, when the browser
 * has no accelerated WebGL. Choose explicitly: WebGL, otherwise the slower plain CPU engine.
 */
async function chooseBackend(api: typeof FaceApi) {
  const tf = api.tf as unknown as { setBackend(name: string): Promise<boolean>; ready(): Promise<void> };
  const accelerated = await tf.setBackend("webgl").catch(() => false);
  if (!accelerated) await tf.setBackend("cpu");
  await tf.ready();
}

/** Downloads the library and models on first use only. */
export function loadFaceApi() {
  loading ??= (async () => {
    // The browser build is named explicitly so the Node build never enters the bundle.
    const api = (await import("@vladmandic/face-api/dist/face-api.esm.js")) as unknown as typeof FaceApi;
    await chooseBackend(api);
    await Promise.all([
      api.nets.ssdMobilenetv1.loadFromUri(MODEL_PATH),
      api.nets.faceLandmark68Net.loadFromUri(MODEL_PATH),
      api.nets.faceRecognitionNet.loadFromUri(MODEL_PATH),
    ]);
    return api;
  })().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

export async function detectFaces(image: Blob): Promise<Face[]> {
  const api = await loadFaceApi();
  const bitmap = await createImageBitmap(image, { imageOrientation: "from-image" });
  const size = fitWithin(bitmap.width, bitmap.height, 1280);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();

  const results = await api
    .detectAllFaces(canvas, new api.SsdMobilenetv1Options({ minConfidence: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptors();

  return results.map(({ detection, descriptor }) => {
    const { x, y, width, height } = detection.box;
    return {
      id: newId(),
      box: { x: x / size.width, y: y / size.height, width: width / size.width, height: height / size.height },
      descriptor: Array.from(descriptor),
    };
  });
}
