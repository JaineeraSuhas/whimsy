export interface Face {
  id: string;
  /** Fractions (0-1) of the image, so the box is independent of resolution. */
  box: { x: number; y: number; width: number; height: number };
  descriptor: number[];
  /** Big, sharp and facing the camera. */
  clear: boolean;
  /** Id shared by faces the user has merged into one person. */
  merged?: string;
  /** Faces the user has said are somebody else. */
  apart?: string[];
}

export interface Photo {
  id: string;
  name: string;
  /** Capture time from EXIF, falling back to the file's modification time. */
  takenAt: number;
  addedAt: number;
  width: number;
  height: number;
  type: string;
  size: number;
  thumbnail: Blob;
  gps?: { lat: number; lon: number };
  location?: string;
  /** Undefined until the photo has been scanned for faces. */
  faces?: Face[];
  /** Which face models produced `faces`; older results are scanned again. */
  faceModel?: number;
}

/** The full-size files, kept apart from Photo so listing the library stays light. */
export interface Original {
  id: string;
  file: Blob;
  /** JPEG copy, only for formats the browser cannot display (HEIC/HEIF). */
  display?: Blob;
}

export interface Person {
  id: string;
  name: string;
  /** True once the user has typed a name. */
  named: boolean;
  faceIds: string[];
  photoIds: string[];
  thumbnail: Blob;
}
