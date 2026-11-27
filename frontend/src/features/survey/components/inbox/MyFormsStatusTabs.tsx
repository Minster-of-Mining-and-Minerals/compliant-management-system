"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export type InboxStatusTab = "all" | "pending" | "completed";

export default function MyFormsStatusTabs({
  activeTab,
  onChange,
  counts,
}: {
  activeTab: InboxStatusTab;
  onChange: (tab: InboxStatusTab) => void;
  counts: Record<InboxStatusTab, number>;
}) {
  const t = useTranslations("MyForms.tabs");
  const tabs: { id: InboxStatusTab; label: string }[] = [
    { id: "all", label: t("all") },
    { id: "pending", label: t("pending") },
    { id: "completed", label: t("completed") },
  ];

  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1">
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "dark:hover:text-foreground text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-muted-foreground dark:hover:bg-muted",
            )}
          >
            <span>{tab.label}</span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[11px]",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-slate-100 text-slate-600 dark:bg-muted dark:text-muted-foreground",
              )}
            >
              {counts[tab.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
