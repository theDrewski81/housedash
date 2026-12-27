"use client";

import type { ReactNode } from "react";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
} from "@heroicons/react/24/outline";
import Clock from "@/components/ui/Clock";
import { useDashboardHeader, useWidgetNavigation } from "@/components/layout/dashboard-shell";

interface WidgetProps {
  name: string;
  /** Summary: the tile on the home screen, and the side panel when opened. */
  children: ReactNode;
  /** Heading above the opened widget's content. */
  expandedTitle: string;
  /** Buttons beside the opened widget's heading. */
  expandedActions?: ReactNode;
  expandedContent: ReactNode;
  className?: string;
  isExpanded?: boolean;
  onExpandToggle?: () => void;
}

function NavigationButtons({ className }: { className: string }) {
  const { goPrev, goNext } = useWidgetNavigation();
  const buttonClass =
    "flex h-12 min-w-16 flex-1 items-center justify-center rounded-full bg-raised transition-colors hover:bg-raised/80 split:h-[3.375rem]";
  return (
    <div className={`gap-3 ${className}`}>
      <button type="button" onClick={goPrev} className={buttonClass} aria-label="Previous widget">
        <ChevronLeftIcon className="h-6 w-6" />
      </button>
      <button type="button" onClick={goNext} className={buttonClass} aria-label="Next widget">
        <ChevronRightIcon className="h-6 w-6" />
      </button>
    </div>
  );
}

/** A widget as a tile on the home screen or, when expanded, as a full-screen view. */
export default function Widget({
  name,
  children,
  expandedTitle,
  expandedActions,
  expandedContent,
  className = "",
  isExpanded = false,
  onExpandToggle,
}: WidgetProps) {
  const header = useDashboardHeader();

  if (!isExpanded) {
    return (
      <section className={`min-w-0 border-t border-line pt-1.5 ${className}`}>
        <h2 className="text-[1.0625rem] font-semibold text-muted">
          <button
            type="button"
            onClick={onExpandToggle}
            className="flex h-12 w-full items-center justify-between text-left transition-colors hover:text-ink"
            aria-label={`Expand ${name}`}
          >
            {name}
            <ChevronDownIcon className="h-[1.375rem] w-[1.375rem]" />
          </button>
        </h2>
        {children}
      </section>
    );
  }

  const collapseButton = (
    <button
      type="button"
      onClick={onExpandToggle}
      className="btn-icon -mr-3 !text-ink"
      aria-label={`Collapse ${name}`}
    >
      <ChevronUpIcon className="h-[1.375rem] w-[1.375rem]" />
    </button>
  );

  return (
    <>
      <div className="px-5 pt-2 split:hidden">{header}</div>
      <aside className="flex shrink-0 flex-col bg-panel px-5 py-5 split:w-[21.25rem] split:overflow-y-auto split:p-8">
        <div className="hidden split:block">
          <Clock size="small" />
        </div>
        <div className="split:mt-14">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="text-[1.6875rem] font-medium">{name}</h2>
            <div className="flex items-center split:hidden">
              <NavigationButtons className="flex" />
              {collapseButton}
            </div>
          </div>
          {children}
        </div>
        <NavigationButtons className="mt-auto hidden pt-6 split:flex" />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col px-5 split:px-9 split:pt-3.5">
        <div className="hidden split:block">{header}</div>
        <div className="mt-2.5 flex min-h-[3.375rem] flex-wrap items-center gap-3">
          <h3 className="mr-auto text-[1.9375rem] font-medium tracking-[-0.02em]">{expandedTitle}</h3>
          {expandedActions}
          <div className="hidden split:block">{collapseButton}</div>
        </div>
        <div className="mt-4 flex min-h-0 flex-1 flex-col pb-7 split:overflow-y-auto">{expandedContent}</div>
      </main>
    </>
  );
}
