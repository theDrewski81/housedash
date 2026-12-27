import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "./globals.css";
import ThemeSync from "@/components/layout/ThemeSync";
import { LIGHT_THEME, THEME_BOOT_SCRIPT } from "@/lib/theme";
import SessionProvider from "@/components/providers/SessionProvider";
import QueryProvider from "@/components/providers/QueryProvider";

export const metadata: Metadata = {
  title: "Home Dashboard",
  description: "Interactive home dashboard for household management",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Dashboard",
  },
};

export const viewport: Viewport = {
  themeColor: LIGHT_THEME.canvas,
  // Reach the screen edges; the layout keeps clear of notches with env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <SessionProvider>
          <QueryProvider>
            <ThemeSync />
            {children}
          </QueryProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
