"use client";

import { useTranslations } from "next-intl";
import { Calendar } from "lucide-react";
import { formatDate } from "@/utils/date";
import { getDaysRemaining } from "./inboxHelpers";

export default function FormDeadlineIndicator({
  closesAt,
  closingSoon,
}: {
  closesAt: string | null;
  closingSoon: boolean;
}) {
  const t = useTranslations("MyForms.card");
  if (!closesAt) return null;

  const days = getDaysRemaining(closesAt);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
        closingSoon
          ? "bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
          : "bg-slate-100 text-slate-600 dark:bg-muted dark:text-muted-foreground"
      }`}
    >
      <Calendar aria-hidden className="h-3 w-3" />
      {closingSoon && days === 0
        ? t("closingToday")
        : closingSoon && days !== null
          ? t("closingSoon", { days })
          : t("closes", { date: formatDate(closesAt) })}
    </span>
  );
}
