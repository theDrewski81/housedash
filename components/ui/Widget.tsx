"use client";

import type { ReactNode } from "react";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import Clock from "@/components/ui/Clock";
import { useDashboardHeader, useWidgetNavigation } from "@/components/layout/dashboard-shell";

/** What a widget shows differently on phones. */
interface PhoneView {
  /** The widget on the home screen. Tapping anywhere on it opens the widget. */
  tile: ReactNode;
  /** Replaces the title and subtitle at the top of the opened widget. */
  header?: ReactNode;
  /** Title of the opened widget; its name by default. */
  title?: string;
  subtitle?: ReactNode;
}

interface WidgetProps {
  name: string;
  /** Summary: the tile on the home screen, and the side panel when opened. */
  children: ReactNode;
  /** Heading above the opened widget's content. */
  expandedTitle: string;
  /** Buttons beside the opened widget's heading. */
  expandedActions?: ReactNode;
  /** The button that opens and closes the widget's add form. */
  addAction?: { label: string; isOpen: boolean; onToggle: () => void };
  expandedContent: ReactNode;
  phone: PhoneView;
  className?: string;
  isExpanded?: boolean;
  onExpandToggle?: () => void;
}

function NavigationButtons() {
  const { goPrev, goNext } = useWidgetNavigation();
  const buttonClass =
    "flex h-[3.375rem] min-w-16 flex-1 items-center justify-center rounded-full bg-raised transition-colors hover:bg-raised/80";
  return (
    <div className="mt-auto flex gap-3 pt-6">
      <button type="button" onClick={goPrev} className={buttonClass} aria-label="Previous widget">
        <ChevronLeftIcon className="h-6 w-6" />
      </button>
      <button type="button" onClick={goNext} className={buttonClass} aria-label="Next widget">
        <ChevronRightIcon className="h-6 w-6" />
      </button>
    </div>
  );
}

/** One line on the phone home screen: name, detail and a headline number. */
export function PhoneSummaryRow({
  name,
  detail,
  value,
}: {
  name: string;
  detail: ReactNode;
  value: ReactNode;
}) {
  return (
    <div className="flex min-h-[3.75rem] items-center gap-3 border-t border-line py-1.5">
      <div className="min-w-0 flex-1">
        <h2 className="text-[1.0625rem] font-semibold leading-snug">{name}</h2>
        <div className="truncate text-[0.9375rem] text-muted">{detail}</div>
      </div>
      <div className="shrink-0 text-2xl tracking-[-0.025em]">{value}</div>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" aria-hidden />
    </div>
  );
}

/** A widget as a tile on the home screen or, when expanded, as a full-screen view. */
export default function Widget({
  name,
  children,
  expandedTitle,
  expandedActions,
  addAction,
  expandedContent,
  phone,
  className = "",
  isExpanded = false,
  onExpandToggle,
}: WidgetProps) {
  const { header } = useDashboardHeader();

  if (!isExpanded) {
    return (
      <>
        <section className="relative min-w-0 split:hidden">
          {phone.tile}
          <button
            type="button"
            onClick={onExpandToggle}
            className="absolute inset-0 w-full rounded-lg"
            aria-label={`Open ${name}`}
          />
        </section>
        <section className={`hidden min-w-0 border-t border-line pt-1.5 split:block ${className}`}>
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
      </>
    );
  }

  return (
    <>
      <header className="phone-header shrink-0 bg-panel px-5 pb-[1.125rem] pt-[calc(1.125rem+env(safe-area-inset-top))] split:hidden">
        {phone.header ?? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto min-w-0">
              <h2 className="text-[1.75rem] font-medium leading-tight tracking-[-0.02em]">
                {phone.title ?? name}
              </h2>
              {phone.subtitle && <div className="mt-0.5 text-base text-muted">{phone.subtitle}</div>}
            </div>
            {expandedActions}
          </div>
        )}
      </header>
      <aside className="hidden w-[21.25rem] shrink-0 flex-col overflow-y-auto bg-panel p-8 split:flex">
        <Clock size="small" />
        <div className="mt-14">
          <h2 className="mb-5 text-[1.6875rem] font-medium">{name}</h2>
          {children}
        </div>
        <NavigationButtons />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col px-5 split:px-9 split:pt-3.5">
        <div className="hidden split:block">
          {header}
          <div className="mt-2.5 flex min-h-[3.375rem] flex-wrap items-center gap-3">
            <h3 className="mr-auto text-[1.9375rem] font-medium tracking-[-0.02em]">{expandedTitle}</h3>
            {expandedActions}
            {addAction && (
              <button type="button" onClick={addAction.onToggle} className="btn btn-primary">
                {addAction.isOpen ? (
                  "Cancel"
                ) : (
                  <>
                    <PlusIcon className="h-5 w-5 stroke-2" />
                    {addAction.label}
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onExpandToggle}
              className="btn-icon -mr-3 !text-ink"
              aria-label={`Collapse ${name}`}
            >
              <ChevronUpIcon className="h-[1.375rem] w-[1.375rem]" />
            </button>
          </div>
        </div>
        {/* On phones, leave room to scroll the end of the list clear of the tabs and Add button. */}
        <div
          className={`mt-3 flex min-h-0 flex-1 flex-col split:mt-4 split:overflow-y-auto split:pb-7 ${
            addAction ? "pb-44" : "pb-28"
          }`}
        >
          {expandedContent}
        </div>
      </main>
      {addAction && (
        <button
          type="button"
          onClick={addAction.onToggle}
          className="btn btn-primary fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-5 z-30 h-14 shadow-lg shadow-black/30 split:hidden"
        >
          <PlusIcon className="h-6 w-6 stroke-2" />
          {addAction.label}
        </button>
      )}
    </>
  );
}
