"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";

export default function FormStatusBadge({
  hasResponded,
  closingSoon,
}: {
  hasResponded: boolean;
  closingSoon: boolean;
}) {
  const t = useTranslations("MyForms.card");

  if (hasResponded) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
        <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />
        {t("statusCompleted")}
      </span>
    );
  }

  if (closingSoon) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
        {t("statusClosingSoon")}
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-muted dark:text-muted-foreground">
      <Clock aria-hidden className="h-3.5 w-3.5" />
      {t("statusPending")}
    </span>
  );
}
