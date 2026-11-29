"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ThemeProvider as NextThemesProvider } from "next-themes";

const ADMIN_ROUTE_PREFIXES = [
  "/basedata",
  "/compliants",
  "/dashboard",
  "/feedbacks",
  "/my-complaints",
  "/notifications",
  "/profile",
  "/survey-admin",
  "/surveys",
  "/users",
];

// Render Day on the first paint for browsers that still have the old preference.
const themeClasses = { light: "light", dark: "dark", system: "light" };

function stripLocale(pathname: string): string {
  const segments = pathname.split("/");
  if (segments.length > 1 && ["en", "am"].includes(segments[1])) {
    return "/" + segments.slice(2).join("/");
  }
  return pathname;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const rawPathname = usePathname() || "/";
  const pathname = stripLocale(rawPathname);
  const isAdminRoute = ADMIN_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      value={themeClasses}
      disableTransitionOnChange
      storageKey="mom-admin-theme"
      forcedTheme={isAdminRoute ? undefined : "light"}
    >
      {children}
    </NextThemesProvider>
  );
}
