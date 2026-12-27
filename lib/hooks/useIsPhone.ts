"use client";

import { useSyncExternalStore } from "react";

/** Below Tailwind's `split` breakpoint: one column, with tabs along the bottom. */
const PHONE_QUERY = "(max-width: 899.98px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Whether the phone layout is showing. The server can't know, so it answers false: use Tailwind's
 * `split:` for what shows on page load, and this for what behaves differently once in use.
 */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false
  );
}
