"use client";

import { SidebarTrigger } from "@/components/ui/sidebar";
import NotificationDropdown from "./NotificationDropdown";
import { ThemeSwitcher } from "./ThemeSwitcher";
import HeaderBreadcrumb from "../common/HeaderBreadcrumb";

interface HeaderProps {
  title?: string;
}

/**
 * The admin top bar uses the sidebar palette in dark mode.
 * The profile lives in the sidebar footer (SidebarUserCard).
 */
export function Header({ title }: HeaderProps) {
  return (
    <header
      data-print-hide
      className="sticky top-0 z-30 flex shrink-0 flex-col bg-primary text-white dark:bg-sidebar dark:text-foreground"
    >
      <div className="flex h-14 items-center gap-2 border-b-[3px] border-golden-bright px-3 dark:border-b dark:border-sidebar-border sm:h-16 sm:gap-3 sm:px-6">
        <SidebarTrigger className="h-10 w-10 shrink-0 rounded-lg bg-white/10 text-white hover:bg-white/20 hover:text-white dark:bg-muted/60 dark:text-foreground dark:hover:bg-muted" />
        <HeaderBreadcrumb variant="dark" />
        <div className="ml-auto flex items-center gap-2">
          <ThemeSwitcher />
          <NotificationDropdown variant="dark" />
        </div>
      </div>
    </header>
  );
}
