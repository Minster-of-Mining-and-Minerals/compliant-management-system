"use client";

import { createElement } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/utils/date";
import type { SurveyListItem } from "@/redux/types/survey";
import FormActionsMenu, { type FormActionCallbacks } from "./FormActionsMenu";
import CollectionStatusBadge from "./CollectionStatusBadge";
import { getActiveRoundsCount, getFormIcon, getFormType, getTotalResponses } from "./formHelpers";

export default function FormCard({
  survey,
  canManage,
  callbacks,
}: {
  survey: SurveyListItem;
  canManage: boolean;
  callbacks: FormActionCallbacks;
}) {
  const locale = useLocale();
  const tStatus = useTranslations("SurveyAdmin.status");
  const tFilters = useTranslations("SurveyAdmin.filters");
  const tTable = useTranslations("SurveyAdmin.table");

  const type = getFormType(survey);
  const openRounds = getActiveRoundsCount(survey);
  const responses = getTotalResponses(survey);
  const title = locale === "am" ? survey.title_am || survey.title : survey.title;

  return (
    <div className="dark:hover:border-border flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-border dark:bg-card">
      <div className="flex items-start justify-between gap-3">
        <Link href={`/survey-admin/${survey.survey_id}`} className="group flex items-start gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {createElement(getFormIcon(survey), { className: "h-5 w-5" })}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-slate-900 group-hover:text-primary dark:text-white">
              {title}
            </h3>
            <p className="dark:text-muted-foreground truncate font-mono text-xs text-slate-500">/{survey.code}</p>
          </div>
        </Link>
        <CollectionStatusBadge survey={survey} />
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-muted/50">
        <div>
          <span className="dark:text-muted-foreground block text-[11px] text-slate-500">{tTable("version")}</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-white">v{survey.latest_version}</span>
        </div>
        <div>
          <span className="dark:text-muted-foreground block text-[11px] text-slate-500">{tTable("rounds")}</span>
          <span className="font-semibold text-slate-900 dark:text-white">
            {survey.rounds.length} {openRounds > 0 ? `(${openRounds} ${tStatus("roundOpen").toLowerCase()})` : ""}
          </span>
        </div>
        <div>
          <span className="dark:text-muted-foreground block text-[11px] text-slate-500">{tTable("responses")}</span>
          <span className="font-semibold text-slate-900 dark:text-white">{responses.toLocaleString()}</span>
        </div>
      </div>

      <div className="dark:text-muted-foreground flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-border">
        <span>
          {type === "survey" ? tFilters("typeSurvey") : tFilters("typeForm")}
          {survey.updated_at ? ` · ${formatDate(survey.updated_at)}` : ""}
        </span>
        <FormActionsMenu survey={survey} canManage={canManage} callbacks={callbacks} />
      </div>
    </div>
  );
}
