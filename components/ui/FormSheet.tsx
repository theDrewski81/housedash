"use client";

import type { ReactNode } from "react";
import Dialog from "@/components/ui/Dialog";
import { useIsPhone } from "@/lib/hooks/useIsPhone";

interface FormSheetProps {
  /** Title of the sheet on phones. */
  title: string;
  /** Buttons beside the title on phones. */
  titleActions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** A form that sits in the page on the tablet and slides up from the bottom on phones. */
export default function FormSheet({ title, titleActions, onClose, children }: FormSheetProps) {
  const isPhone = useIsPhone();
  if (!isPhone) return <div className="form-panel">{children}</div>;

  return (
    <Dialog label={title} onClose={onClose}>
      <div className="-mb-1 flex min-h-11 items-center">
        <h3 className="mr-auto text-[1.375rem] font-medium">{title}</h3>
        {titleActions}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </Dialog>
  );
}
