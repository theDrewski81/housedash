import type { MetadataRoute } from "next";
import { LIGHT_THEME } from "@/lib/theme";

/**
 * Web app manifest so the app can be installed and opened in standalone/fullscreen
 * (no browser tabs or URL bar). Used for kiosk mode on tablet: "Add to Home Screen"
 * then open from home screen.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Home Dashboard",
    short_name: "Dashboard",
    description: "Household dashboard: weather, schedule, dinners, groceries, budget",
    start_url: "/login",
    display: "standalone",
    background_color: LIGHT_THEME.canvas,
    theme_color: LIGHT_THEME.canvas,
    orientation: "any",
    // Chrome on Android needs raster icons (192px and 512px) before it offers
    // "Install app"; an SVG-only manifest falls back to a plain shortcut at best.
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
