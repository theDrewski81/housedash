"use client";

import type { ComponentType, SVGProps } from "react";
import {
  BanknotesIcon,
  CalendarIcon,
  HomeIcon,
  ShoppingCartIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";

function ForkKnifeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21v-7h-2V7c0-2 1-4 2-4z" />
    </svg>
  );
}

/** Weather has no tab: it opens from the top of the home screen. */
const TABS = [
  { id: null, label: "Home", Icon: HomeIcon },
  { id: "schedule", label: "Schedule", Icon: CalendarIcon },
  { id: "dinners", label: "Dinners", Icon: ForkKnifeIcon },
  { id: "groceries", label: "Groceries", Icon: ShoppingCartIcon },
  { id: "budget", label: "Budget", Icon: BanknotesIcon },
  { id: "projects", label: "Projects", Icon: ViewColumnsIcon },
] as const satisfies readonly {
  id: string | null;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}[];

export type PhoneTabId = (typeof TABS)[number]["id"];

interface PhoneTabsProps {
  /** The open widget, or null on the home screen. */
  current: string | null;
  onSelect: (id: PhoneTabId) => void;
}

export default function PhoneTabs({ current, onSelect }: PhoneTabsProps) {
  return (
    <nav
      aria-label="Widgets"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center bg-panel px-1 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] split:hidden"
    >
      {TABS.map(({ id, label, Icon }) => {
        const isCurrent = id === current;
        return (
          <button
            key={label}
            type="button"
            onClick={() => onSelect(id)}
            aria-current={isCurrent ? "page" : undefined}
            className={`flex h-[3.75rem] min-w-0 max-w-28 flex-1 flex-col items-center justify-center gap-1 text-xs ${
              isCurrent ? "font-bold text-accent" : "font-medium text-muted"
            }`}
          >
            <Icon className="h-6 w-6" aria-hidden />
            {label}
          </button>
        );
      })}
    </nav>
  );
}
