"use client";

import { useTranslations } from "next-intl";
import { CheckCircle2, ClipboardList, Clock } from "lucide-react";

export default function MyFormsSummaryCards({
  available,
  pending,
  completed,
}: {
  available: number;
  pending: number;
  completed: number;
}) {
  const t = useTranslations("MyForms.summary");

  const cards = [
    {
      label: t("available"),
      value: available,
      sub: t("openScope"),
      icon: ClipboardList,
      tone: "bg-primary/10 text-primary",
    },
    {
      label: t("pending"),
      value: pending,
      sub: t("openScope"),
      icon: Clock,
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
    },
    {
      label: t("completed"),
      value: completed,
      sub: t("openScope"),
      icon: CheckCircle2,
      tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-border dark:bg-card"
          >
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-slate-500 dark:text-muted-foreground">
                {card.label}
              </span>
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                {card.value}
              </span>
              <span className="dark:text-muted-foreground text-[11px] text-slate-400">{card.sub}</span>
            </div>
            <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${card.tone}`}>
              <Icon aria-hidden className="h-5 w-5" />
            </span>
          </div>
        );
      })}
    </div>
  );
}
