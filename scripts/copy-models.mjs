// Copies the ONNX Runtime engine into public/ so the site serves it itself (no third-party CDN).
// The face models in public/models are part of the repository:
//   yunet.onnx - face detector, MIT licence      (github.com/opencv/opencv_zoo)
//   sface.onnx - face recogniser, Apache-2.0     (github.com/opencv/opencv_zoo)
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const from = join("node_modules", "onnxruntime-web", "dist");
const to = join("public", "ort");
mkdirSync(to, { recursive: true });
for (const file of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) copyFileSync(join(from, file), join(to, file));
