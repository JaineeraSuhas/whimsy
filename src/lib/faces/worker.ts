// Face detection and embedding, off the main thread so the page keeps scrolling smoothly.
import * as ort from "onnxruntime-web/wasm";
import { DETECTOR_SIZE, TEMPLATE, decodeDetections, headTurn, normalise, similarityTransform, type Point } from "./vision";

export interface WorkerFace {
  box: { x: number; y: number; width: number; height: number };
  descriptor: number[];
  clear: boolean;
}

ort.env.wasm.wasmPaths = "/ort/";
ort.env.wasm.numThreads = 1; // More needs cross-origin isolation.
ort.env.logLevel = "error";
// The recogniser file carries harmless notes that would otherwise be printed as errors.
const options: ort.InferenceSession.SessionOptions = { logSeverityLevel: 3 };

let sessions: Promise<{ detector: ort.InferenceSession; recogniser: ort.InferenceSession }> | null = null;

/** A large download over a poor connection can drop, so try a few times before giving up. */
async function download(url: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
}

function load() {
  sessions ??= Promise.all([
    download("/models/yunet.onnx").then((model) => ort.InferenceSession.create(model, options)),
    download("/models/sface.onnx").then((model) => ort.InferenceSession.create(model, options)),
  ]).then(([detector, recogniser]) => ({ detector, recogniser }));
  sessions.catch(() => (sessions = null));
  return sessions;
}

/** Pixels as the planar float tensor the models expect. */
function toTensor(context: OffscreenCanvasRenderingContext2D, size: number, order: "rgb" | "bgr") {
  const { data } = context.getImageData(0, 0, size, size);
  const values = new Float32Array(3 * size * size);
  const channels = order === "rgb" ? [0, 1, 2] : [2, 1, 0];
  for (let i = 0; i < size * size; i++) {
    for (let c = 0; c < 3; c++) values[c * size * size + i] = data[i * 4 + channels[c]];
  }
  return new ort.Tensor("float32", values, [1, 3, size, size]);
}

function canvas(size: number) {
  const context = new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  return context;
}

/** Variance of the Laplacian: low for blurred faces. */
function sharpness(context: OffscreenCanvasRenderingContext2D) {
  const { data } = context.getImageData(0, 0, 112, 112);
  const grey = (x: number, y: number) => {
    const i = (y * 112 + x) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };
  let sum = 0;
  let squares = 0;
  let n = 0;
  for (let y = 17; y < 95; y++) {
    for (let x = 17; x < 95; x++) {
      const v = 4 * grey(x, y) - grey(x - 1, y) - grey(x + 1, y) - grey(x, y - 1) - grey(x, y + 1);
      sum += v;
      squares += v * v;
      n++;
    }
  }
  return squares / n - (sum / n) ** 2;
}

async function analyse(blob: Blob): Promise<WorkerFace[]> {
  const { detector, recogniser } = await load();
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(DETECTOR_SIZE / bitmap.width, DETECTOR_SIZE / bitmap.height);
    const frame = canvas(DETECTOR_SIZE);
    frame.drawImage(bitmap, 0, 0, bitmap.width * scale, bitmap.height * scale);
    const raw = await detector.run({ [detector.inputNames[0]]: toTensor(frame, DETECTOR_SIZE, "bgr") });
    const outputs = Object.fromEntries(Object.entries(raw).map(([name, t]) => [name, t.data as Float32Array]));

    const faces: WorkerFace[] = [];
    for (const found of decodeDetections(outputs)) {
      // Back to the original image, so the crop keeps all the detail there is.
      const points = found.points.map(([x, y]): Point => [x / scale, y / scale]);
      const width = found.width / scale;
      const height = found.height / scale;
      if (Math.min(width, height) < 24) continue;

      // Straighten the face: eyes, nose and mouth go where the recogniser expects them.
      const { a, b, tx, ty } = similarityTransform(points, TEMPLATE);
      const aligned = canvas(112);
      const sum = new Array<number>(128).fill(0);
      for (const mirrored of [false, true]) {
        aligned.setTransform(1, 0, 0, 1, 0, 0);
        aligned.clearRect(0, 0, 112, 112);
        if (mirrored) aligned.setTransform(-1, 0, 0, 1, 112, 0);
        aligned.transform(a, b, -b, a, tx, ty);
        aligned.drawImage(bitmap, 0, 0);
        const result = await recogniser.run({ [recogniser.inputNames[0]]: toTensor(aligned, 112, "rgb") });
        // Adding the mirrored view's embedding steadies faces seen from one side.
        normalise(result[recogniser.outputNames[0]].data as Float32Array).forEach((v, i) => (sum[i] += v));
      }

      const clear = found.score >= 0.85 && Math.min(width, height) >= 40 && headTurn(points) < 0.3 && sharpness(aligned) >= 40;
      faces.push({
        box: {
          x: found.x / scale / bitmap.width,
          y: found.y / scale / bitmap.height,
          width: width / bitmap.width,
          height: height / bitmap.height,
        },
        descriptor: normalise(sum),
        clear,
      });
    }
    return faces;
  } finally {
    bitmap.close();
  }
}

export type Request = { id: number; image?: Blob };
export type Response = { id: number; faces?: WorkerFace[]; error?: string };

// One picture at a time.
let queue: Promise<unknown> = Promise.resolve();

self.onmessage = ({ data }: MessageEvent<Request>) => {
  queue = queue.then(async () => {
    try {
      const faces = data.image ? await analyse(data.image) : (await load(), []);
      self.postMessage({ id: data.id, faces } satisfies Response);
    } catch (error) {
      self.postMessage({ id: data.id, error: String(error) } satisfies Response);
    }
  });
};
