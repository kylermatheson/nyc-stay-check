import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCATE_MESSAGES, LOCATE_TIMEOUT_MS, locateOnce } from "./locate";

const boundary = JSON.parse(readFileSync(resolve(__dirname, "../../public/data/nyc_boundary.geojson"), "utf8"));

const fix = (lat: number, lng: number, accuracy = 20) => ({
  getCurrentPosition: (ok: PositionCallback) =>
    ok({ coords: { latitude: lat, longitude: lng, accuracy } } as GeolocationPosition),
});
const fail = (code: number) => ({
  getCurrentPosition: (_ok: PositionCallback, err?: PositionErrorCallback | null) =>
    err?.({ code } as GeolocationPositionError),
});

describe("locateOnce", () => {
  it("returns the fix inside NYC", async () => {
    expect(await locateOnce(fix(40.7484, -73.9857, 15), boundary)).toEqual({
      kind: "ok", lat: 40.7484, lng: -73.9857, accuracy: 15,
    });
  });

  it("outside the city on the map: no position is returned, so the map stays put", async () => {
    const r = await locateOnce(fix(40.744, -74.0324), boundary); // Hoboken
    expect(r).toEqual({ kind: "outside" });
    expect(`${LOCATE_MESSAGES.outside.title} ${LOCATE_MESSAGES.outside.body}`).toBe(
      "You're outside the city on the map. This app covers New York City and San Francisco. Switch cities or search an address.",
    );
  });

  it("permission denied", async () => {
    expect(await locateOnce(fail(1), boundary)).toEqual({ kind: "denied" });
    expect(LOCATE_MESSAGES.denied.body).toMatch(/allow location/);
  });

  it("timeout after 10 s, one fix per tap, no cached position", async () => {
    let opts: PositionOptions | undefined;
    const geo = {
      getCurrentPosition: (_ok: PositionCallback, err?: PositionErrorCallback | null, o?: PositionOptions) => {
        opts = o;
        err?.({ code: 3 } as GeolocationPositionError);
      },
    };
    expect(await locateOnce(geo, boundary)).toEqual({ kind: "timeout" });
    expect(opts).toMatchObject({ timeout: LOCATE_TIMEOUT_MS, maximumAge: 0 });
    expect(LOCATE_TIMEOUT_MS).toBe(10_000);
    expect(`${LOCATE_MESSAGES.timeout.title} ${LOCATE_MESSAGES.timeout.body}`).toBe(
      "Couldn't find your location. Try again or search an address.",
    );
  });

  it("no geolocation support", async () => {
    expect(await locateOnce(undefined, boundary)).toEqual({ kind: "unavailable" });
  });
});
