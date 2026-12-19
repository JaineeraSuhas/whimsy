// Copies the face models into public/ so the site serves them itself (no third-party CDN).
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const from = join("node_modules", "@vladmandic", "face-api", "model");
const to = join("public", "models");
mkdirSync(to, { recursive: true });
for (const name of ["ssd_mobilenetv1_model", "face_landmark_68_model", "face_recognition_model"]) {
  for (const file of [`${name}-weights_manifest.json`, `${name}.bin`]) copyFileSync(join(from, file), join(to, file));
}
