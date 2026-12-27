"use client";

import { type ReactNode, useEffect, useRef } from "react";

interface DialogProps {
  /** Accessible name, read out when the dialog opens. */
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/** Modal dialog. Closes on Escape or a tap outside. */
export default function Dialog({ label, onClose, children }: DialogProps) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // The on-screen keyboard covers fixed elements instead of moving them, so lift phone sheets above it.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const onResize = () => {
      const covered = viewport.scale > 1 ? 0 : window.innerHeight - viewport.height;
      backdropRef.current?.style.setProperty("--keyboard-height", `${Math.max(0, covered)}px`);
    };
    onResize();
    viewport.addEventListener("resize", onResize);
    return () => viewport.removeEventListener("resize", onResize);
  }, []);

  return (
    <div ref={backdropRef} className="dialog-backdrop" role="presentation" data-no-swipe onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="dialog"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
