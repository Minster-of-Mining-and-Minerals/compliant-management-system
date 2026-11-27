"use client";

import { useTranslations } from "next-intl";
import { ClipboardList, FileEdit, MessageSquareText, Radio } from "lucide-react";
import type { SurveyListItem } from "@/redux/types/survey";
import { getActiveRoundsCount, getFormStatus, getTotalResponses } from "./formHelpers";

export default function FormSummaryCards({
  surveys,
  loading,
}: {
  surveys: SurveyListItem[];
  loading?: boolean;
}) {
  const t = useTranslations("SurveyAdmin.summary");

  const totalForms = surveys.length;
  const activeRounds = surveys.reduce((sum, s) => sum + getActiveRoundsCount(s), 0);
  const totalResponses = surveys.reduce((sum, s) => sum + getTotalResponses(s), 0);
  const draftForms = surveys.filter((s) => getFormStatus(s) === "draft").length;

  const cards = [
    { label: t("totalForms"), value: totalForms, icon: ClipboardList, tone: "text-slate-700 bg-slate-100 dark:bg-muted dark:text-foreground" },
    { label: t("activeRounds"), value: activeRounds, icon: Radio, tone: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300" },
    { label: t("totalResponses"), value: totalResponses, icon: MessageSquareText, tone: "text-primary bg-primary/10" },
    { label: t("draftForms"), value: draftForms, icon: FileEdit, tone: "text-amber-700 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300" },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-border dark:bg-card"
          >
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-500 dark:text-muted-foreground">
                {card.label}
              </span>
              {loading ? (
                <div className="h-7 w-14 animate-pulse rounded bg-slate-200 dark:bg-muted" />
              ) : (
                <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {card.value.toLocaleString()}
                </span>
              )}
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
