"use client";

import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useIsTablet } from "@/lib/hooks/useIsTablet";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useSession();
  const isTablet = useIsTablet();
  const kioskAttempted = useRef(false);
  const [browserOrigin, setBrowserOrigin] = useState("");
  const errorParam = searchParams.get("error");
  const showAccountCreationDisabled = errorParam === "OAuthCreateAccount";
  const showConfigError =
    errorParam === "OAuthCallback" ||
    errorParam === "OAuthSignin" ||
    errorParam === "Callback";
  const showGenericError =
    !!errorParam &&
    !showAccountCreationDisabled &&
    !showConfigError;

  useEffect(() => {
    if (typeof window !== "undefined") {
      setBrowserOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/dashboard");
    }
  }, [status, router]);

  useEffect(() => {
    const search = typeof window !== "undefined" ? window.location.search : "";
    // Kiosk only on tablet; phones get standard mobile (Google sign-in only)
    if (!isTablet || kioskAttempted.current) return;

    // URLSearchParams decodes + as space; base64 tokens often contain +. Parse manually.
    let kioskToken: string | null = null;
    const queryString = search ? search.slice(1) : "";
    if (queryString) {
      for (const pair of queryString.split("&")) {
        const eq = pair.indexOf("=");
        if (eq > 0 && pair.slice(0, eq) === "kiosk") {
          kioskToken = decodeURIComponent(pair.slice(eq + 1));
          break;
        }
      }
    }
    if (!kioskToken && typeof window !== "undefined") {
      kioskToken = localStorage.getItem("kioskToken");
    }

    if (kioskToken) {
      kioskAttempted.current = true;
      // Kiosk uses dedicated API + signed cookie (bypasses NextAuth Credentials)
      fetch("/api/auth/kiosk-signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: kioskToken }),
      })
        .then((res) => {
          if (res.ok) {
            localStorage.setItem("kioskToken", kioskToken);
            router.replace("/dashboard");
          } else {
            router.replace("/login?error=CredentialsSignin");
          }
        })
        .catch(() => router.replace("/login?error=CredentialsSignin"));
    }
  }, [isTablet, router]);

  return (
    <main className="flex min-h-screen-safe flex-col items-center justify-center p-6 sm:p-24">
      <div className="z-10 max-w-md w-full">
        <h1 className="mb-8 text-center text-5xl font-light tracking-[-0.03em]">Home Dashboard</h1>
        <div className="rounded-3xl bg-panel p-8">
          {showAccountCreationDisabled && (
            <p className="text-accent text-base mb-4 p-3 bg-accent/10 border border-accent/40 rounded-xl">
              Sign-in failed. New accounts may not be accepted at this time. Contact an administrator if you need access.
            </p>
          )}
          {showConfigError && (
            <div className="text-accent text-base mb-4 p-3 bg-accent/10 border border-accent/40 rounded-xl space-y-2">
              <p className="font-medium text-accent">
                Sign-in failed (OAuth callback / configuration).
              </p>
              <p className="text-ink">
                Most often <code className="bg-canvas px-1 rounded">NEXTAUTH_URL</code> on the
                server does not match the address you use in the browser, or a reverse proxy is not
                forwarding <code className="bg-canvas px-1">Host</code> and{" "}
                <code className="bg-canvas px-1">X-Forwarded-Proto</code>.
              </p>
              {browserOrigin ? (
                <ul className="text-[0.9375rem] text-ink list-disc pl-4 space-y-1.5">
                  <li>
                    You opened this page at:{" "}
                    <code className="bg-canvas px-1 rounded break-all">{browserOrigin}</code>
                    . Set <code className="bg-canvas px-1">NEXTAUTH_URL</code> in the server{" "}
                    <code className="bg-canvas px-1">.env</code> to exactly that value (no trailing
                    slash; same <code className="bg-canvas px-1">http</code> vs{" "}
                    <code className="bg-canvas px-1">https</code>). Then restart the app.
                  </li>
                  <li>
                    In Google Cloud Console → OAuth 2.0 Client → Authorized redirect URIs, include:{" "}
                    <code className="bg-canvas px-1 rounded break-all">
                      {browserOrigin}/api/auth/callback/google
                    </code>
                  </li>
                  <li>
                    See README → &quot;Troubleshooting: login sends me back to the login screen&quot;
                    for proxy examples.
                  </li>
                </ul>
              ) : null}
            </div>
          )}
          {showGenericError && (
            <p className="text-accent text-base mb-4 p-3 bg-accent/10 border border-accent/40 rounded-xl">
              Sign-in failed. Please try again or contact an administrator.
            </p>
          )}
          <button
            onClick={() => {
              router.replace("/login");
              signIn("google", { callbackUrl: "/dashboard" });
            }}
            className="w-full btn btn-primary"
          >
            Sign in with Google
          </button>
          {isTablet && (
            <p className="text-base text-muted mt-4 text-center">
              Or use kiosk mode (tablet): open with <code className="text-ink">?kiosk=YOUR_TOKEN</code>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <main className="flex min-h-screen-safe flex-col items-center justify-center p-6 sm:p-24">
        <div className="text-muted">Loading...</div>
      </main>
    }>
      <LoginContent />
    </Suspense>
  );
}
