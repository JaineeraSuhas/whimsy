export interface Settings {
  /** Send photo GPS coordinates to OpenStreetMap to get a place name. */
  placeNames: boolean;
  /** Scan photos for faces on this device. */
  faces: boolean;
}

const KEY = "whimsy:settings";
export const DEFAULT_SETTINGS: Settings = { placeNames: false, faces: false };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private browsing can refuse storage; the setting then lasts for this visit only.
  }
}
