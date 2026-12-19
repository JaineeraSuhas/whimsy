import { afterEach, describe, expect, it, vi } from "vitest";
import { formatPlace, reverseGeocode, roundCoordinates } from "@/lib/geocode";
import { fitWithin, isHeic } from "@/lib/ingest";

afterEach(() => vi.unstubAllGlobals());

describe("geocoding", () => {
  it("sends only approximate coordinates", () => {
    expect(roundCoordinates({ lat: 12.971599, lon: 77.594566 })).toBe("12.97,77.59");
  });

  it("formats the parts that exist", () => {
    expect(formatPlace({ town: "Mysuru", country: "India" })).toBe("Mysuru, India");
    expect(formatPlace(undefined)).toBeUndefined();
  });

  it("asks once for nearby photos and never throws", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ address: { city: "Pune" } })));
    vi.stubGlobal("fetch", fetch);
    const results = await Promise.all([
      reverseGeocode({ lat: 18.5201, lon: 73.8561 }),
      reverseGeocode({ lat: 18.5204, lon: 73.8559 }),
    ]);
    expect(results).toEqual(["Pune", "Pune"]);
    expect(fetch).toHaveBeenCalledTimes(1);
    fetch.mockRejectedValue(new Error("offline"));
    await expect(reverseGeocode({ lat: 1, lon: 1 })).resolves.toBeUndefined();
  });
});

describe("upload helpers", () => {
  it("never enlarges a thumbnail", () => {
    expect(fitWithin(4000, 2000, 640)).toEqual({ width: 640, height: 320 });
    expect(fitWithin(100, 50, 640)).toEqual({ width: 100, height: 50 });
  });

  it("recognises HEIC by name or type", () => {
    expect(isHeic({ name: "IMG.HEIC", type: "" })).toBe(true);
    expect(isHeic({ name: "a", type: "image/heif" })).toBe(true);
    expect(isHeic({ name: "a.jpg", type: "image/jpeg" })).toBe(false);
  });
});
