"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BarChart3, ExternalLink, Lock, MessageSquareText, RotateCcw, TrendingUp } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useGetSurveyResultsQuery } from "@/redux/api/surveyApi";
import type { SurveyListItem } from "@/redux/types/survey";
import { useDepartmentOptions } from "../../useDepartmentOptions";
import { isAnonymousSurvey } from "../dashboard/formHelpers";
import { FieldSummaryCard } from "../analytics/FieldSummaryCard";
import {
  EmptyState,
  ErrorState,
  MetricCard,
  SectionCard,
  TabHeader,
  TabLoadingSkeleton,
} from "./shared";

const ALL_DEPTS = "__all__";

export default function FormAnalyticsTab({
  survey,
  canViewResults,
}: {
  survey: SurveyListItem;
  canViewResults: boolean;
}) {
  const locale = useLocale();
  const tWork = useTranslations("SurveyAdmin.workspace");
  const [roundId, setRoundId] = useState(survey.rounds[0]?.round_id ?? "");
  const [department, setDepartment] = useState("");
  const { options: departmentOptions } = useDepartmentOptions();

  const { data, isLoading, isError, refetch } = useGetSurveyResultsQuery(
    { roundId, department: department || undefined },
    { skip: !roundId || !canViewResults },
  );

  const isSurvey = isAnonymousSurvey(survey);

  if (!canViewResults) {
    return (
      <SectionCard className="p-8 text-center text-sm text-slate-600 dark:text-muted-foreground">
        {tWork("noAnalyticsPermission")}
      </SectionCard>
    );
  }

  if (!survey.rounds.length) {
    return (
      <EmptyState
        icon={BarChart3}
        title={tWork("noRoundsYet")}
        description={tWork("createRoundToAnalyze")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <TabHeader
        title={tWork("analyticsHeading")}
        description={tWork("analyticsDesc")}
        actions={
          roundId ? (
            <Link
              href={`/survey-admin/results/${roundId}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden />
              {tWork("openPrintableReport")}
              <ExternalLink className="h-3 w-3" aria-hidden />
            </Link>
          ) : undefined
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-border dark:bg-card">
        <Select value={roundId} onValueChange={setRoundId}>
          <SelectTrigger className="h-9 w-52 text-xs" aria-label={tWork("selectRound")}>
            <SelectValue placeholder={tWork("selectRound")} />
          </SelectTrigger>
          <SelectContent>
            {survey.rounds.map((r) => (
              <SelectItem key={r.round_id} value={r.round_id}>
                {r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={department || ALL_DEPTS}
          onValueChange={(v) => setDepartment(v === ALL_DEPTS ? "" : v)}
        >
          <SelectTrigger className="h-9 w-60 text-xs" aria-label={tWork("allDepartments")}>
            <SelectValue placeholder={tWork("allDepartments")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_DEPTS}>{tWork("allDepartments")}</SelectItem>
            {departmentOptions.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {department && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setDepartment("")}
            className="dark:text-muted-foreground dark:hover:text-foreground h-9 px-2.5 text-xs text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            {tWork("resetFilters")}
          </Button>
        )}
      </div>

      {isLoading && <TabLoadingSkeleton rows={isSurvey ? 3 : 1} />}
      {isError && (
        <ErrorState
          message={tWork("loadAnalyticsError")}
          retryLabel={tWork("tryAgain")}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && data?.suppressed && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-5 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
          <div>
            <p className="font-semibold">{tWork("suppressedTitle")}</p>
            <p className="mt-1 text-xs leading-relaxed opacity-90">
              {tWork("suppressedDesc", {
                min: data.minGroupSize,
                count: data.responseCount,
              })}
            </p>
          </div>
        </div>
      )}

      {!isLoading && !isError && data && !data.suppressed && (
        <div className="flex flex-col gap-5">
          {/* Summary Statistics */}
          <div className={`grid grid-cols-1 gap-4 ${isSurvey ? "sm:grid-cols-3" : "sm:grid-cols-1 max-w-xs"}`}>
            <MetricCard
              label={tWork("kpiTotalResponses")}
              value={data.responseCount.toLocaleString()}
              icon={MessageSquareText}
            />
            {isSurvey && (
              <>
                <MetricCard
                  label={tWork("satisfactionIndex")}
                  value={
                    data.overall?.index !== null && data.overall?.index !== undefined
                      ? `${data.overall.index}%`
                      : "—"
                  }
                  icon={TrendingUp}
                  highlight
                />
                <MetricCard
                  label={tWork("averageRating")}
                  value={
                    data.overall?.average !== null && data.overall?.average !== undefined
                      ? `${data.overall.average} / ${data.scale.max}`
                      : "—"
                  }
                  icon={BarChart3}
                />
              </>
            )}
          </div>

          {data.responseCount === 0 && (
            <EmptyState
              icon={BarChart3}
              title={tWork("noAnalyticsDataTitle")}
              description={tWork("noAnalyticsDataDesc")}
            />
          )}

          {/* Statement Scores (Satisfaction Surveys) */}
          {data.statements.length > 0 && (
            <SectionCard>
              <h3 className="mb-4 text-[15px] font-semibold text-slate-900 dark:text-white">
                {tWork("statementScoresHeading")}
              </h3>
              <div className="space-y-4">
                {data.statements.map((st) => {
                  const stLabel =
                    locale === "am"
                      ? st.short?.am || st.label.am || st.label.en
                      : st.short?.en || st.label.en;
                  const pct = st.index ?? 0;
                  return (
                    <div key={st.key} className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <span lang={locale} className="font-medium text-slate-800 dark:text-foreground">
                          {stLabel}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums text-slate-600 dark:text-muted-foreground">
                          {st.index !== null ? `${st.index}%` : "—"} · avg {st.average ?? "—"} (n={st.n})
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          )}

          {/* Dynamic Field Summaries */}
          {data.dynamicFieldSummaries && data.dynamicFieldSummaries.length > 0 && (
            <SectionCard>
              <h3 className="mb-4 text-[15px] font-semibold text-slate-900 dark:text-white">
                {tWork("fieldSummariesHeading")}
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.dynamicFieldSummaries.map((item) => (
                  <FieldSummaryCard
                    key={item.key}
                    item={item}
                    locale={locale}
                    totalResponses={data.responseCount}
                  />
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      )}
    </div>
  );
}
