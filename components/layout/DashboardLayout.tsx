"use client";

import { ReactNode, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import type { AppSession } from "@/lib/session";
import { isAdministrationRole } from "@/lib/user-roles";
import AccountMenu from "@/components/layout/AccountMenu";
import HourlyPageRefresh from "@/components/layout/HourlyPageRefresh";
import LiveUpdates from "@/components/layout/LiveUpdates";
import { DashboardHeaderContext } from "@/components/layout/dashboard-shell";

interface DashboardLayoutProps {
  children: ReactNode;
  /** When provided (e.g. from server layout for kiosk), used instead of useSession so kiosk users see the header and can sign out. */
  session?: AppSession | null;
}

function useIsStandaloneOrFullscreen(): boolean {
  const [value, setValue] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mqStandalone = window.matchMedia("(display-mode: standalone)");
    const mqFullscreen = window.matchMedia("(display-mode: fullscreen)");
    const check = () => setValue(mqStandalone.matches || mqFullscreen.matches);
    check();
    mqStandalone.addEventListener("change", check);
    mqFullscreen.addEventListener("change", check);
    return () => {
      mqStandalone.removeEventListener("change", check);
      mqFullscreen.removeEventListener("change", check);
    };
  }, []);
  return value;
}

export default function DashboardLayout({ children, session: sessionProp }: DashboardLayoutProps) {
  const { data: nextAuthSession, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const session = sessionProp ?? nextAuthSession;
  const isOnSettings =
    pathname?.startsWith("/dashboard/admin/") ?? false;
  const isAdmin = isAdministrationRole(session?.user?.role);
  const isKiosk = session != null && "isKiosk" in session && (session as AppSession).isKiosk === true;
  const isStandaloneOrFullscreen = useIsStandaloneOrFullscreen();
  const [kioskHintDismissed, setKioskHintDismissed] = useState(false);
  const showKioskInstallHint = isKiosk && !isStandaloneOrFullscreen && !kioskHintDismissed;

  if (sessionProp === undefined && status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-muted">Loading...</div>
      </div>
    );
  }

  if (!session) {
    router.push("/login");
    return null;
  }

  const handleSignOut = () => {
    if (isKiosk) {
      fetch("/api/auth/kiosk-signout", { method: "POST", credentials: "include" })
        .then(() => router.push("/login"))
        .catch(() => router.push("/login"));
    } else {
      signOut({ callbackUrl: "/login" });
    }
  };

  const installHint = showKioskInstallHint ? (
    <div className="mb-3 flex items-center justify-between gap-4 rounded-xl bg-accent/10 px-4 py-2 text-base text-accent">
      <p>
        For full-screen kiosk (no browser bar): add this app to your home screen, then open it from there.
      </p>
      <button
        type="button"
        onClick={() => setKioskHintDismissed(true)}
        className="h-10 shrink-0 font-semibold hover:text-accent/80"
      >
        Dismiss
      </button>
    </div>
  ) : null;

  const accountMenu = (
    <AccountMenu userName={session.user?.name} showSettings={isAdmin} onSignOut={handleSignOut} />
  );

  const header = (
    <>
      <header className="flex h-12 items-center justify-between gap-4 text-base">
        {isAdmin ? (
          <Link
            href={isOnSettings ? "/dashboard" : "/dashboard/admin/settings"}
            className="flex h-full items-center text-[1.0625rem] font-semibold"
          >
            {isOnSettings ? "Dashboard" : "Settings"}
          </Link>
        ) : (
          <Link href="/dashboard" className="flex h-full items-center text-[1.0625rem] font-semibold">
            Home Dashboard
          </Link>
        )}
        <div className="flex h-full min-w-0 items-center gap-3 text-muted">
          {session.user?.image && (
            <img
              src={session.user.image}
              alt={session.user.name || "User"}
              className="h-8 w-8 rounded-full"
            />
          )}
          <span className="truncate">{session.user?.name}</span>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-full shrink-0 transition-colors hover:text-ink"
          >
            Sign Out
          </button>
        </div>
      </header>
      {installHint}
    </>
  );

  return (
    <DashboardHeaderContext.Provider value={{ header, accountMenu, installHint }}>
      <HourlyPageRefresh />
      <LiveUpdates />
      {isOnSettings ? (
        <div className="safe-area">
          <div className="min-h-screen-safe mx-auto max-w-6xl px-5 pb-10 pt-3.5 sm:px-9">
            {header}
            <main className="mt-4">{children}</main>
          </div>
        </div>
      ) : (
        children
      )}
    </DashboardHeaderContext.Provider>
  );
}
