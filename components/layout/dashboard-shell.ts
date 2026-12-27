"use client";

import { type ReactNode, createContext, useContext } from "react";

interface DashboardHeader {
  /** Page header, placed inside the dashboard's content column. */
  header: ReactNode;
  /** Menu button with settings and sign out, which replaces the header on phones. */
  accountMenu: ReactNode;
  /** Tip for browsers signed in as the kiosk. Already part of `header`. */
  installHint: ReactNode;
}

/** Built by DashboardLayout. */
export const DashboardHeaderContext = createContext<DashboardHeader>({
  header: null,
  accountMenu: null,
  installHint: null,
});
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
