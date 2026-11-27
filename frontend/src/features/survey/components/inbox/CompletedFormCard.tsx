"use client";

import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, ClipboardList, FileText } from "lucide-react";
import type { MySurveyRound } from "@/redux/types/survey";
import FormPrivacyIndicator from "./FormPrivacyIndicator";
import { isSurveyType } from "./inboxHelpers";

export default function CompletedFormCard({ round }: { round: MySurveyRound }) {
  const locale = useLocale();
  const t = useTranslations("MyForms.card");
  const isSurvey = isSurveyType(round);
  const title = locale === "am" ? round.survey.title_am || round.survey.title : round.survey.title;
  const Icon = isSurvey ? ClipboardList : FileText;

  return (
    <article className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white/80 p-4 dark:border-border dark:bg-card/70">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-muted dark:text-muted-foreground">
            <Icon aria-hidden className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 lang={locale} className="truncate text-sm font-semibold text-slate-900 dark:text-white">
              {title}
            </h3>
            <span className="dark:text-muted-foreground text-xs text-slate-500">{t("roundLabel", { name: round.name })}</span>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />
          {t("completedBadge")}
        </span>
      </div>

      <p className="text-xs text-slate-600 dark:text-muted-foreground">{t("thankYou")}</p>
      <FormPrivacyIndicator isAnonymous={isSurvey} />
    </article>
  );
}
