"use client";

import { useState, ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "@heroicons/react/24/outline";

interface CollapsibleSectionProps {
  title: string;
  children: ReactNode;
  defaultCollapsed?: boolean;
}

export default function CollapsibleSection({
  title,
  children,
  defaultCollapsed = true,
}: CollapsibleSectionProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  return (
    <section className="bg-panel rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="w-full flex items-center gap-2 px-6 py-5 text-left hover:bg-control/50 transition-colors"
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <ChevronRightIcon className="h-5 w-5 text-muted shrink-0" />
        ) : (
          <ChevronDownIcon className="h-5 w-5 text-muted shrink-0" />
        )}
        <h2 className="text-xl font-semibold">{title}</h2>
      </button>
      {!collapsed && <div className="px-6 pb-6 pt-0">{children}</div>}
    </section>
  );
}
