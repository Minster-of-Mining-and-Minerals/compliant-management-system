"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/utils/date";
import type { SurveyListItem } from "@/redux/types/survey";
import FormActionsMenu, { type FormActionCallbacks } from "./FormActionsMenu";
import CollectionStatusBadge from "./CollectionStatusBadge";
import { getActiveRoundsCount, getFormIcon, getFormType, getTotalResponses } from "./formHelpers";

export default function FormsDataTable({
  surveys,
  canManage,
  callbacks,
}: {
  surveys: SurveyListItem[];
  canManage: boolean;
  callbacks: FormActionCallbacks;
}) {
  const locale = useLocale();
  const tTable = useTranslations("SurveyAdmin.table");
  const tStatus = useTranslations("SurveyAdmin.status");
  const tFilters = useTranslations("SurveyAdmin.filters");

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card">
      <table className="w-full min-w-[960px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600 dark:border-border dark:bg-muted/60 dark:text-muted-foreground">
            <th scope="col" className="px-4 py-3">{tTable("formName")}</th>
            <th scope="col" className="px-4 py-3">{tTable("type")}</th>
            <th scope="col" className="px-4 py-3">{tTable("audience")}</th>
            <th scope="col" className="px-4 py-3">{tTable("status")}</th>
            <th scope="col" className="px-4 py-3">{tTable("version")}</th>
            <th scope="col" className="px-4 py-3">{tTable("rounds")}</th>
            <th scope="col" className="px-4 py-3">{tTable("responses")}</th>
            <th scope="col" className="px-4 py-3">{tTable("lastModified")}</th>
            <th scope="col" className="px-4 py-3 text-right">{tTable("actions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-border">
          {surveys.map((survey) => {
            const Icon = getFormIcon(survey);
            const type = getFormType(survey);
            const openRounds = getActiveRoundsCount(survey);
            const responses = getTotalResponses(survey);
            const title = locale === "am" ? survey.title_am || survey.title : survey.title;

            return (
              <tr
                key={survey.survey_id}
                className="h-[68px] transition-colors hover:bg-slate-50/70 dark:hover:bg-muted/40"
              >
                <td className="px-4 py-3">
                  <Link href={`/survey-admin/${survey.survey_id}`} className="group flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary dark:bg-muted dark:text-muted-foreground">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900 group-hover:text-primary dark:text-foreground dark:group-hover:text-foreground dark:group-hover:underline">
                        {title}
                      </div>
                      <div className="dark:text-muted-foreground truncate font-mono text-xs text-slate-500">/{survey.code}</div>
                    </div>
                  </Link>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-muted-foreground">
                  {type === "survey" ? tFilters("typeSurvey") : tFilters("typeForm")}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-muted-foreground">
                  {survey.audience === "internal" ? tFilters("audienceInternal") : tFilters("audienceExternal")}
                </td>
                <td className="px-4 py-3">
                  <CollectionStatusBadge survey={survey} />
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-muted-foreground">
                  v{survey.latest_version}
                </td>
                <td className="px-4 py-3 text-xs text-slate-700 dark:text-muted-foreground">
                  {survey.rounds.length}
                  {openRounds > 0 && (
                    <span className="dark:bg-emerald-950/60 dark:text-emerald-300 ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                      {openRounds} {tStatus("roundOpen").toLowerCase()}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm font-medium text-slate-900 dark:text-white">
                  {responses.toLocaleString()}
                </td>
                <td className="dark:text-muted-foreground px-4 py-3 text-xs text-slate-500">
                  {survey.updated_at ? formatDate(survey.updated_at) : "—"}
                </td>
                <td className="px-4 py-3">
                  <FormActionsMenu survey={survey} canManage={canManage} callbacks={callbacks} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
