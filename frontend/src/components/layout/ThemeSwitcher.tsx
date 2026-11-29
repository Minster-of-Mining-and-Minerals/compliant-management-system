"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const emptySubscribe = () => () => {};

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const t = useTranslations("Theme");
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (theme === "system") setTheme("light");
  }, [theme, setTheme]);

  const isDark = mounted && theme === "dark";
  const Icon = isDark ? Sun : Moon;
  const label = t(isDark ? "switchToDay" : "switchToDark");

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="h-9 w-9 rounded-lg bg-white/10 text-white hover:bg-white/20 hover:text-white focus-visible:ring-2 focus-visible:ring-ring dark:bg-muted/60 dark:text-foreground dark:hover:bg-muted"
    >
      <Icon className="h-4 w-4" aria-hidden />
    </Button>
  );
}
