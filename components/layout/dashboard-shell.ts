"use client";

import { type ReactNode, createContext, useContext } from "react";

/** The page header, built by DashboardLayout and placed inside the dashboard's content column. */
export const DashboardHeaderContext = createContext<ReactNode>(null);
export const useDashboardHeader = () => useContext(DashboardHeaderContext);

interface WidgetNavigation {
  goPrev: () => void;
  goNext: () => void;
}

/** Moves between opened widgets. */
export const WidgetNavigationContext = createContext<WidgetNavigation>({
  goPrev: () => {},
  goNext: () => {},
});
export const useWidgetNavigation = () => useContext(WidgetNavigationContext);
