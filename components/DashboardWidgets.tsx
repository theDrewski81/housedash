"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import Clock from "@/components/ui/Clock";
import { WidgetNavigationContext, useDashboardHeader } from "@/components/layout/dashboard-shell";
import WeatherWidget from "@/components/widgets/WeatherWidget";
import ScheduleWidget from "@/components/widgets/ScheduleWidget";
import DinnersWidget from "@/components/widgets/DinnersWidget";
import GroceriesWidget from "@/components/widgets/GroceriesWidget";
import BudgetWidget from "@/components/widgets/BudgetWidget";
import ProjectsWidget from "@/components/widgets/ProjectsWidget";

/** Order when moving between opened widgets. */
const WIDGETS = {
  weather: WeatherWidget,
  schedule: ScheduleWidget,
  dinners: DinnersWidget,
  groceries: GroceriesWidget,
  budget: BudgetWidget,
  projects: ProjectsWidget,
} as const;

type WidgetId = keyof typeof WIDGETS;
const WIDGET_IDS = Object.keys(WIDGETS) as WidgetId[];

const SWIPE_THRESHOLD_PX = 50;

/** Whether a sideways swipe on `target` already means something else: a drag, a dialog or a scroll. */
function handlesSidewaysTouch(target: Element, container: Element): boolean {
  if (target.closest("[data-no-swipe]")) return true;
  for (let el: Element | null = target; el && el !== container; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === "auto") return true;
  }
  return false;
}

const LAYOUT_CLASS = "flex min-h-screen-safe flex-col bg-canvas split:h-screen-safe split:flex-row";

export default function DashboardWidgets() {
  const header = useDashboardHeader();
  const [expanded, setExpanded] = useState<WidgetId | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const move = useCallback(
    (step: number) =>
      setExpanded((id) =>
        id === null
          ? null
          : WIDGET_IDS[(WIDGET_IDS.indexOf(id) + step + WIDGET_IDS.length) % WIDGET_IDS.length]
      ),
    []
  );
  const navigation = useMemo(() => ({ goPrev: () => move(-1), goNext: () => move(1) }), [move]);

  // On phones the page itself scrolls, so start each view at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [expanded]);

  useEffect(() => {
    if (expanded === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        navigation.goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        navigation.goNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded, navigation]);

  const onTouchStart = (e: React.TouchEvent) => {
    const { clientX, clientY } = e.targetTouches[0];
    touchStart.current = handlesSidewaysTouch(e.target as Element, e.currentTarget)
      ? null
      : { x: clientX, y: clientY };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStart.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStart.current.x;
    const deltaY = e.changedTouches[0].clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(deltaX) <= Math.abs(deltaY)) return;
    if (deltaX > SWIPE_THRESHOLD_PX) navigation.goPrev();
    else if (deltaX < -SWIPE_THRESHOLD_PX) navigation.goNext();
  };

  if (expanded !== null) {
    const ExpandedWidget = WIDGETS[expanded];
    return (
      <WidgetNavigationContext.Provider value={navigation}>
        <div
          className={LAYOUT_CLASS}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          data-dashboard-split
        >
          <ExpandedWidget isExpanded onExpandToggle={() => setExpanded(null)} />
        </div>
      </WidgetNavigationContext.Provider>
    );
  }

  return (
    <div className={LAYOUT_CLASS} data-dashboard-split>
      <div className="px-5 pt-2 split:hidden">{header}</div>
      <aside className="flex shrink-0 flex-col gap-8 bg-panel px-5 py-6 split:w-[28.25rem] split:overflow-y-auto split:px-9 split:py-[1.875rem]">
        <Clock size="large" />
        <WeatherWidget className="mt-auto !border-edge" onExpandToggle={() => setExpanded("weather")} />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-6 px-5 pb-7 pt-4 split:overflow-y-auto split:px-9 split:pt-3.5">
        <div className="-mb-4 hidden split:block">{header}</div>
        <DinnersWidget onExpandToggle={() => setExpanded("dinners")} />
        <ScheduleWidget onExpandToggle={() => setExpanded("schedule")} />
        <div className="mt-auto grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-[9.375rem_minmax(0,1fr)_11.875rem]">
          <GroceriesWidget onExpandToggle={() => setExpanded("groceries")} />
          <BudgetWidget onExpandToggle={() => setExpanded("budget")} />
          <ProjectsWidget onExpandToggle={() => setExpanded("projects")} />
        </div>
      </main>
    </div>
  );
}
