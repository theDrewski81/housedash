import { describe, expect, it } from "vitest";
import {
  DARK_THEME,
  LIGHT_THEME,
  type Rgb,
  type ThemeToken,
  blendTheme,
  fallbackSunTimes,
  getDarkness,
  hexToRgb,
  isValidSunTimes,
  themeToCssText,
} from "./theme";

const HOUR = 3600;
const sunrise = Date.UTC(2026, 11, 26, 15, 0) / 1000;
const sunset = sunrise + 10 * HOUR;
const sun = { sunrise, sunset };
const at = (unixSeconds: number) => getDarkness(unixSeconds * 1000, sun, 120);

describe("getDarkness", () => {
  it("is light from sunrise until the evening fade starts", () => {
    expect(at(sunrise)).toBe(0);
    expect(at(sunrise + 4 * HOUR)).toBe(0);
    expect(at(sunset - 2 * HOUR)).toBe(0);
  });

  it("fades to dark over the two hours before sunset", () => {
    expect(at(sunset - 1.5 * HOUR)).toBeCloseTo(0.25);
    expect(at(sunset - HOUR)).toBeCloseTo(0.5);
    expect(at(sunset - 1)).toBeCloseTo(1, 3);
    expect(at(sunset)).toBe(1);
  });

  it("stays dark overnight, then fades to light over the two hours before sunrise", () => {
    const nextSunrise = sunrise + 24 * HOUR;
    expect(at(sunset + 5 * HOUR)).toBe(1);
    expect(at(nextSunrise - 2 * HOUR)).toBe(1);
    expect(at(nextSunrise - HOUR)).toBeCloseTo(0.5);
    expect(at(nextSunrise - 1)).toBeCloseTo(0, 3);
  });

  it("handles the early morning before today's sunrise", () => {
    expect(at(sunrise - 5 * HOUR)).toBe(1);
    expect(at(sunrise - 0.5 * HOUR)).toBeCloseTo(0.25);
  });

  it("keeps working from sun times saved days ago", () => {
    expect(at(sunrise + 3 * 24 * HOUR + 4 * HOUR)).toBe(0);
    expect(at(sunset + 3 * 24 * HOUR - HOUR)).toBeCloseTo(0.5);
  });

  it("never jumps by more than one step a minute, even when the day is shorter than the fade", () => {
    for (const times of [sun, { sunrise, sunset: sunrise + HOUR }, { sunrise, sunset: sunrise + 23 * HOUR }]) {
      const longestStep = 1 / 60 + 1e-9;
      let previous = getDarkness(sunrise * 1000, times, 120);
      for (let minute = 1; minute <= 24 * 60; minute++) {
        const next = getDarkness((sunrise + minute * 60) * 1000, times, 120);
        expect(Math.abs(next - previous)).toBeLessThanOrEqual(longestStep);
        previous = next;
      }
    }
  });
});

describe("sun times", () => {
  it("rejects missing or impossible values", () => {
    expect(isValidSunTimes(sun)).toBe(true);
    expect(isValidSunTimes({ sunrise: 0, sunset: 0 })).toBe(false);
    expect(isValidSunTimes({ sunrise: sunset, sunset: sunrise })).toBe(false);
    expect(isValidSunTimes({ sunrise: "1", sunset: 2 })).toBe(false);
    expect(isValidSunTimes(null)).toBe(false);
  });

  it("falls back to fixed local times", () => {
    const noon = new Date(2026, 11, 26, 12);
    const midnight = new Date(2026, 11, 26, 0);
    expect(getDarkness(noon.getTime(), fallbackSunTimes(noon))).toBe(0);
    expect(getDarkness(midnight.getTime(), fallbackSunTimes(midnight))).toBe(1);
  });
});

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("blendTheme", () => {
  it("matches the light and dark palettes at the ends", () => {
    for (const token of Object.keys(LIGHT_THEME) as ThemeToken[]) {
      expect(blendTheme(0)[token]).toEqual(hexToRgb(LIGHT_THEME[token]));
      expect(blendTheme(1)[token]).toEqual(hexToRgb(DARK_THEME[token]));
    }
  });

  it("keeps text readable (4.5:1) at every point of the fade", () => {
    const surfaces: ThemeToken[] = ["canvas", "panel", "control", "raised"];
    const text: ThemeToken[] = ["ink", "muted", "accent", "danger", "success"];
    for (let step = 0; step <= 20; step++) {
      const colors = blendTheme(step / 20);
      for (const surface of surfaces) {
        for (const token of text) {
          expect(contrast(colors[token], colors[surface]), `${token} on ${surface} at ${step}/20`)
            .toBeGreaterThanOrEqual(4.5);
        }
      }
      for (const fill of ["accent", "danger"] as const) {
        expect(contrast(colors["accent-ink"], colors[fill])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("produces CSS that the boot script's safety check accepts", () => {
    expect(themeToCssText(blendTheme(0.37))).toMatch(/^[-a-z0-9:; ]+$/);
  });
});
