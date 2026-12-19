"use client";

import { useLiveUpdates } from "@/lib/hooks/useLiveUpdates";

/** Keeps dashboard widgets in sync with changes made on other devices. */
export default function LiveUpdates() {
  useLiveUpdates();
  return null;
}
