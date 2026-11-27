"use client";

import { useTranslations } from "next-intl";
import { CheckCircle2, ClipboardList, FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";

export type EmptyKind = "no_available" | "all_completed" | "no_matches" | "no_completed";

export default function MyFormsEmptyState({
  kind,
  onClearFilters,
}: {
  kind: EmptyKind;
  onClearFilters?: () => void;
}) {
  const t = useTranslations("MyForms.empty");

  const config = {
    no_available: {
      icon: ClipboardList,
      title: t("noAvailableTitle"),
      desc: t("noAvailableDesc"),
      tone: "dark:text-muted-foreground text-slate-400",
    },
    all_completed: {
      icon: CheckCircle2,
      title: t("allCompletedTitle"),
      desc: t("allCompletedDesc"),
      tone: "dark:text-emerald-300 text-emerald-600",
    },
    no_matches: {
      icon: FileSearch,
      title: t("noMatchesTitle"),
      desc: t("noMatchesDesc"),
      tone: "dark:text-muted-foreground text-slate-400",
    },
    no_completed: {
      icon: ClipboardList,
      title: t("noCompletedTitle"),
      desc: t("noCompletedDesc"),
      tone: "dark:text-muted-foreground text-slate-400",
    },
  }[kind];

  const Icon = config.icon;

  return (
    <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-input dark:bg-card">
      <Icon aria-hidden className={`h-10 w-10 ${config.tone}`} />
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{config.title}</h3>
      <p className="max-w-md text-sm text-slate-600 dark:text-muted-foreground">{config.desc}</p>
      {kind === "no_matches" && onClearFilters && (
        <Button type="button" variant="outline" onClick={onClearFilters} className="mt-2 h-9 text-xs">
          {t("clearFilters")}
        </Button>
      )}
    </div>
  );
}
