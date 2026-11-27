"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  Layers,
  MessageSquareText,
  Radio,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/utils/date";
import type { RoundStatus, SurveyListItem } from "@/redux/types/survey";
import {
  getFormStatus,
  getFormType,
  getOpenRound,
  getTotalResponses,
  isAnonymousSurvey,
} from "../dashboard/formHelpers";
import PrivacyInformation from "../dashboard/PrivacyInformation";
import type { WorkspaceTab } from "./FormManagementLayout";
import { MetricCard, SectionCard, StatusIndicator, type SemanticTone } from "./shared";

const ROUND_TONE: Record<RoundStatus, SemanticTone> = {
  open: "success",
  closed: "neutral",
  draft: "warning",
};

export default function FormOverviewTab({
  survey,
  onNavigateTab,
}: {
  survey: SurveyListItem;
  onNavigateTab?: (tab: WorkspaceTab) => void;
}) {
  const locale = useLocale();
  const tWork = useTranslations("SurveyAdmin.workspace");
  const tStatus = useTranslations("SurveyAdmin.status");
  const tFilters = useTranslations("SurveyAdmin.filters");

  const totalResponses = getTotalResponses(survey);
  const openRound = getOpenRound(survey);
  const status = getFormStatus(survey);
  const type = getFormType(survey);
  const description = locale === "am" ? survey.description_am || survey.description : survey.description;

  const eligibleStaff = openRound?.eligible_staff ?? 0;
  const participants = openRound?.participants ?? 0;
  const staffPct =
    survey.audience === "internal" && openRound && eligibleStaff > 0
      ? Math.min(100, Math.round((participants / eligibleStaff) * 100))
      : null;
  const remainingStaff = Math.max(0, eligibleStaff - participants);

  const roundStatusLabel = (s: RoundStatus) =>
    s === "open" ? tStatus("roundOpen") : s === "closed" ? tStatus("roundClosed") : tStatus("roundDraft");

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Four KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <MetricCard
          label={tWork("kpiTotalResponses")}
          value={totalResponses.toLocaleString()}
          icon={MessageSquareText}
        />
        <MetricCard
          label={tWork("kpiCurrentRoundResponses")}
          value={openRound ? openRound.responses.toLocaleString() : "—"}
          subtext={openRound ? openRound.name : undefined}
          icon={Radio}
        />
        <MetricCard
          label={tWork("kpiCollectionRounds")}
          value={survey.rounds.length.toLocaleString()}
          icon={Layers}
        />
        <MetricCard
          label={tWork("kpiPublishedVersion")}
          value={`v${survey.latest_version}`}
          icon={BarChart3}
        />
      </div>

      {/* 2. Staff Participation Panel */}
      {staffPct !== null && openRound && (
        <SectionCard>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Users className="h-4 w-4 text-primary" aria-hidden />
                <h3>{tWork("staffParticipationTitle", { round: openRound.name })}</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-muted-foreground">
                {tWork("staffParticipationStats", {
                  participants: participants.toLocaleString(),
                  eligible: eligibleStaff.toLocaleString(),
                  remaining: remainingStaff.toLocaleString(),
                })}
              </p>
            </div>
            <span className="text-2xl font-semibold tracking-tight text-primary tabular-nums">
              {staffPct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={staffPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={tWork("staffParticipationTitle", { round: openRound.name })}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${staffPct}%` }}
            />
          </div>
        </SectionCard>
      )}

      {/* 3. Two-Column Form Information & Recent Collection Rounds */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SectionCard>
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
            {tWork("formInfoHeading")}
          </h3>
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div className="border-b border-slate-100 pb-2.5 dark:border-border">
              <dt className="text-xs text-slate-500 dark:text-muted-foreground">{tWork("urlCodeLabel")}</dt>
              <dd className="mt-0.5 font-mono text-xs font-medium text-slate-900 dark:text-white">
                /{survey.code}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2.5 dark:border-border">
              <dt className="text-xs text-slate-500 dark:text-muted-foreground">{tWork("typeLabel")}</dt>
              <dd className="mt-0.5 text-xs font-medium text-slate-900 dark:text-white">
                {type === "survey" ? tFilters("typeSurvey") : tFilters("typeForm")}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2.5 dark:border-border">
              <dt className="text-xs text-slate-500 dark:text-muted-foreground">{tWork("audienceLabel")}</dt>
              <dd className="mt-0.5 text-xs font-medium text-slate-900 dark:text-white">
                {survey.audience === "internal" ? tFilters("audienceInternal") : tFilters("audienceExternal")}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2.5 dark:border-border">
              <dt className="text-xs text-slate-500 dark:text-muted-foreground">{tWork("statusLabel")}</dt>
              <dd className="mt-0.5 text-xs font-medium text-slate-900 dark:text-white">
                {tStatus(status)}
              </dd>
            </div>
          </dl>
          {description && (
            <div className="mt-4">
              <p className="text-xs text-slate-500 dark:text-muted-foreground">{tWork("descriptionLabel")}</p>
              <p lang={locale} className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-muted-foreground">
                {description}
              </p>
            </div>
          )}
        </SectionCard>

        <SectionCard className="flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                {tWork("recentRoundsHeading")}
              </h3>
              {onNavigateTab && survey.rounds.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onNavigateTab("rounds")}
                  className="h-7 gap-1 px-2 text-xs font-medium text-primary hover:text-primary"
                >
                  {tWork("viewAllRounds")}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              )}
            </div>

            {survey.rounds.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-muted-foreground">
                {tWork("noRoundsYet")}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-border">
                {survey.rounds.slice(0, 5).map((r) => (
                  <li key={r.round_id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <Calendar className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                      <span className="truncate font-medium text-slate-900 dark:text-white">
                        {r.name}
                      </span>
                      <StatusIndicator label={roundStatusLabel(r.status)} tone={ROUND_TONE[r.status]} />
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-slate-500 dark:text-muted-foreground">
                      <span className="tabular-nums">
                        {tWork("responsesCount", { count: r.responses.toLocaleString() })}
                      </span>
                      <Link
                        href={`/survey-admin/results/${r.round_id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {tWork("resultsLink")}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {survey.updated_at && (
            <p className="dark:text-muted-foreground mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-400 dark:border-border">
              {tWork("lastUpdated", { date: formatDate(survey.updated_at) })}
            </p>
          )}
        </SectionCard>
      </div>

      {/* 4. Privacy Information (Anonymous Surveys Only) */}
      {isAnonymousSurvey(survey) && <PrivacyInformation />}
    </div>
  );
}
