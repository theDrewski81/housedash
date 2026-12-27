"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import Clock, { CurrentDate } from "@/components/ui/Clock";
import PhoneTabs from "@/components/layout/PhoneTabs";
import { WidgetNavigationContext, useDashboardHeader } from "@/components/layout/dashboard-shell";
import WeatherWidget from "@/components/widgets/WeatherWidget";
import ScheduleWidget from "@/components/widgets/ScheduleWidget";
import DinnersWidget from "@/components/widgets/DinnersWidget";
import GroceriesWidget from "@/components/widgets/GroceriesWidget";
import BudgetWidget from "@/components/widgets/BudgetWidget";
import ProjectsWidget from "@/components/widgets/ProjectsWidget";
import { useIsPhone } from "@/lib/hooks/useIsPhone";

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

const LAYOUT_CLASS =
  "flex min-h-screen-safe flex-col bg-canvas split:safe-area split:h-screen-safe split:flex-row";

/** The widget named in the address, e.g. /dashboard#dinners. Only phones put one there. */
function widgetInAddress(): WidgetId | null {
  const id = window.location.hash.slice(1) as WidgetId;
  return WIDGET_IDS.includes(id) ? id : null;
}

export default function DashboardWidgets() {
  const { header, accountMenu, installHint } = useDashboardHeader();
  const isPhone = useIsPhone();
  const [expanded, setExpanded] = useState<WidgetId | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  // On phones, keep the open widget in the address so the back button or gesture returns to the home
  // screen instead of leaving the app.
  useEffect(() => {
    if (!isPhone) return;
    const openFromAddress = () => setExpanded(widgetInAddress());
    openFromAddress();
    window.addEventListener("popstate", openFromAddress);
    return () => window.removeEventListener("popstate", openFromAddress);
  }, [isPhone]);

  const show = useCallback(
    (id: WidgetId | null) => {
      setExpanded(id);
      if (!isPhone || id === widgetInAddress()) return;
      const { history, location } = window;
      if (id === null) {
        if (history.state?.openedFromHome) history.back();
        else history.replaceState(null, "", location.pathname + location.search);
      } else if (widgetInAddress() === null) {
        history.pushState({ openedFromHome: true }, "", `#${id}`);
      } else {
        history.replaceState(history.state, "", `#${id}`);
      }
    },
    [isPhone]
  );

  const navigation = useMemo(() => {
    const move = (step: number) => {
      if (expanded === null) return;
      const index = WIDGET_IDS.indexOf(expanded) + step + WIDGET_IDS.length;
      show(WIDGET_IDS[index % WIDGET_IDS.length]);
    };
    return { goPrev: () => move(-1), goNext: () => move(1) };
  }, [expanded, show]);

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
          <ExpandedWidget isExpanded onExpandToggle={() => show(null)} />
        </div>
        <PhoneTabs current={expanded === "weather" ? null : expanded} onSelect={show} />
      </WidgetNavigationContext.Provider>
    );
  }

  return (
    <div className={LAYOUT_CLASS} data-dashboard-split>
      <aside className="flex shrink-0 flex-col bg-panel px-5 pb-4 pt-[calc(0.5rem+env(safe-area-inset-top))] split:w-[28.25rem] split:gap-8 split:overflow-y-auto split:px-9 split:py-[1.875rem]">
        <div className="split:hidden">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-medium">
              <CurrentDate />
            </h1>
            {accountMenu}
          </div>
          {installHint}
        </div>
        <div className="hidden split:block">
          <Clock size="large" />
        </div>
        <WeatherWidget className="mt-auto !border-edge" onExpandToggle={() => show("weather")} />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col px-5 pb-28 split:gap-6 split:overflow-y-auto split:px-9 split:pb-7 split:pt-3.5">
        <div className="-mb-4 hidden split:block">{header}</div>
        <DinnersWidget onExpandToggle={() => show("dinners")} />
        <ScheduleWidget onExpandToggle={() => show("schedule")} />
        <div className="split:mt-auto split:grid split:grid-cols-[9.375rem_minmax(0,1fr)_11.875rem] split:gap-x-8">
          <GroceriesWidget onExpandToggle={() => show("groceries")} />
          <BudgetWidget onExpandToggle={() => show("budget")} />
          <ProjectsWidget onExpandToggle={() => show("projects")} />
        </div>
      </main>
      <PhoneTabs current={null} onSelect={show} />
    </div>
  );
}
