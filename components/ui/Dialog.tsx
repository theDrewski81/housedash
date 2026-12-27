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

  return (
    <div className="dialog-backdrop" role="presentation" data-no-swipe onClick={onClose}>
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
