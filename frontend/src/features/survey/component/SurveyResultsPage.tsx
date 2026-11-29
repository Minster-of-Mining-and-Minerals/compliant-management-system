"use client";

import { ResourceActivityHistory } from "@/features/audit/ResourceActivityHistory";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Building2,
  Calendar,
  ChevronRight,
  GitCompare,
  Layers,
  ListChecks,
  Lock,
  MessageSquare,
  MessageSquareText,
  Printer,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
} from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import {
  useGetSurveyResultsQuery,
  useGetSurveyTextAnswersQuery,
  useListSurveysQuery,
} from "@/redux/api/surveyApi";
import type { RoundStatus, SurveyQuestion } from "@/redux/types/survey";
import { formatDate } from "@/utils/date";
import { cn } from "@/lib/utils";
import { useDepartmentOptions } from "../useDepartmentOptions";
import ExportDropdown from "../components/dashboard/ExportDropdown";
import { getFormType } from "../components/dashboard/formHelpers";
import DepartmentComparisonSection, {
  HiddenGroup,
} from "../components/analytics/DepartmentComparisonSection";
import {
  FieldSummaryCard,
  localizedBilingual,
} from "../components/analytics/FieldSummaryCard";
import {
  EmptyState,
  ErrorState,
  MetricCard,
  SectionCard,
  StatusIndicator,
  TabLoadingSkeleton,
  type SemanticTone,
} from "../components/workspace/shared";

/**
 * Diverging 1–5 scale: dissatisfied (orange) -> neutral (grey) -> satisfied (navy blue).
 */
const SCALE_COLORS = ["#A3420A", "#F0883A", "#D3D7DC", "#3E86C6", "#173F63"];
const SCALE_INK = ["#FFFFFF", "#0F172A", "#0F172A", "#FFFFFF", "#FFFFFF"];

const NONE = "__none__";

type ResultsSection = "summary" | "questions" | "departments" | "comments" | "comparison";

const ROUND_STATUS_TONE: Record<RoundStatus, SemanticTone> = {
  open: "success",
  closed: "neutral",
  draft: "warning",
};

const SKIP_FIELD_TYPES = new Set([
  "heading",
  "paragraph",
  "divider",
  "info_banner",
  "signature",
  "file",
  "hidden",
  "department_picker",
]);

function Change({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="dark:text-muted-foreground text-slate-400">—</span>;
  if (value === 0) return <span className="tabular-nums text-slate-600 dark:text-muted-foreground">±0</span>;
  const up = value > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-semibold tabular-nums",
        up ? "text-emerald-700 dark:text-emerald-400" : "text-orange-700 dark:text-orange-400",
      )}
    >
      {up ? <ArrowUp aria-hidden className="h-3.5 w-3.5" /> : <ArrowDown aria-hidden className="h-3.5 w-3.5" />}
      {up ? "+" : ""}
      {value} pts
    </span>
  );
}

export default function SurveyResultsPage({ roundId }: { roundId: string }) {
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tWork = useTranslations("SurveyAdmin.workspace");
  const tStatus = useTranslations("SurveyAdmin.status");

  const { data: surveys = [] } = useListSurveysQuery();
  const { options: departmentOptions } = useDepartmentOptions();

  const [compare, setCompare] = useState("");
  const [department, setDepartment] = useState("");
  const [groupBy, setGroupBy] = useState("gender");
  const [showTable, setShowTable] = useState(false);
  const [question, setQuestion] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const { data, isLoading, isFetching, isError, refetch } = useGetSurveyResultsQuery({
    roundId,
    groupBy,
    department,
    compare,
  });

  const survey = surveys.find((s) => s.rounds.some((r) => r.round_id === roundId));
  const roundMeta = survey?.rounds.find((r) => r.round_id === roundId);
  const otherRounds = survey?.rounds.filter((r) => r.round_id !== roundId) ?? [];

  useBreadcrumbTitleEffect(data ? `${data.survey.title} · ${data.round.name}` : undefined, roundId);

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(id);
  }, [searchInput]);

  const textQuestion = question || data?.questions.text[0]?.key || "";
  const { data: answers, isFetching: answersLoading } = useGetSurveyTextAnswersQuery(
    { roundId, question: textQuestion, search, department, page },
    { skip: !textQuestion || !data || data.suppressed },
  );

  // Determine available sections based on actual backend data
  const hasQuestions = Boolean(
    data &&
      (data.definition?.sections?.length ||
        data.statements.length > 0 ||
        (data.dynamicFieldSummaries && data.dynamicFieldSummaries.length > 0)),
  );
  const hasDepartments = Boolean(
    data && (data.byDepartment.length > 0 || data.departmentRatings.length > 0),
  );
  const hasComments = Boolean(data && data.questions.text.length > 0);
  const hasComparison = otherRounds.length > 0;

  const availableTabs = useMemo(() => {
    const list: { id: ResultsSection; label: string; icon: typeof BarChart3 }[] = [
      { id: "summary", label: tWork("resultsTabSummary"), icon: BarChart3 },
    ];
    if (hasQuestions) list.push({ id: "questions", label: tWork("resultsTabQuestions"), icon: ListChecks });
    if (hasDepartments) list.push({ id: "departments", label: tWork("resultsTabDepartments"), icon: Building2 });
    if (hasComments) list.push({ id: "comments", label: tWork("resultsTabComments"), icon: MessageSquare });
    if (hasComparison) list.push({ id: "comparison", label: tWork("resultsTabComparison"), icon: GitCompare });
    return list;
  }, [hasQuestions, hasDepartments, hasComments, hasComparison, tWork]);

  const rawSection = searchParams.get("section") as ResultsSection | null;
  const activeSection: ResultsSection =
    rawSection && availableTabs.some((t) => t.id === rawSection) ? rawSection : "summary";

  const setSection = (sec: ResultsSection) => {
    router.replace(`/survey-admin/results/${roundId}?section=${sec}`, { scroll: false });
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % availableTabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + availableTabs.length) % availableTabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = availableTabs.length - 1;
    else return;
    e.preventDefault();
    setSection(availableTabs[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 sm:p-6">
        <TabLoadingSkeleton rows={4} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4 sm:p-6">
        <Link
          href="/survey-admin"
          className="dark:text-muted-foreground dark:hover:text-foreground inline-flex w-fit items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {tWork("backToForms")}
        </Link>
        <ErrorState
          message={tWork("loadAnalyticsError")}
          retryLabel={tWork("tryAgain")}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const isExternal = data.survey.audience === "external";
  const isSurvey =
    getFormType({
      code: data.survey.code,
      title: data.survey.title,
    } as Parameters<typeof getFormType>[0]) === "survey";

  const formTitle = localizedBilingual(
    { en: data.survey.title, am: data.survey.title_am || data.survey.title },
    locale,
  );
  const roundStatusLabel =
    data.round.status === "open"
      ? `${tStatus("roundOpen")} (${tWork("liveResults")})`
      : data.round.status === "closed"
        ? `${tStatus("roundClosed")} (${tWork("finalizedResults")})`
        : tStatus("roundDraft");

  const periodText = (() => {
    const o = data.round.opens_at;
    const c = data.round.closes_at;
    if (!o && !c) return null;
    if (o && c) return `${formatDate(o)} – ${formatDate(c)}`;
    if (o) return `${tWork("opensLabel")} ${formatDate(o)}`;
    return `${tWork("closesLabel")} ${formatDate(c!)}`;
  })();

  const levels = Object.keys(data.scale?.labels ?? {});
  const scored = data.statements.filter((s) => s.average !== null);
  const lowest = scored.length
    ? scored.reduce((a, b) => ((b.average ?? 9) < (a.average ?? 9) ? b : a))
    : null;
  const channelText = Object.entries(data.channels)
    .map(([c, n]) => `${n} ${c === "qr" ? "QR" : c === "web" ? "Web" : c === "staff" ? "Staff" : c}`)
    .join(" · ");

  const staffPct =
    !isExternal && roundMeta?.eligible_staff && roundMeta.eligible_staff > 0
      ? Math.min(100, Math.round(((roundMeta.participants ?? 0) / roundMeta.eligible_staff) * 100))
      : null;

  const selectedDeptLabel = department
    ? departmentOptions.find((d) => d.id === department)?.label
    : null;

  const summaryByKey = new Map(
    (data.dynamicFieldSummaries ?? []).map((item) => [item.key, item]),
  );
  const statementByKey = new Map(data.statements.map((st) => [st.key, st]));

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 sm:p-6" aria-busy={isFetching}>
      {/* Print-Only Official Ministry Header */}
      <div className="dark:border-border hidden border-b border-slate-300 pb-4 print:block">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.png" alt="Ministry of Mines" className="h-12 w-12 object-contain" />
            <div>
              <p className="dark:text-muted-foreground text-xs font-semibold uppercase tracking-wider text-slate-600">
                Ministry of Mines · Official Round Report
              </p>
              <h1 className="dark:text-foreground text-xl font-bold text-slate-900">
                {formTitle} — {data.round.name}
              </h1>
            </div>
          </div>
          <div className="dark:text-muted-foreground text-right text-xs text-slate-600">
            <p>Generated: {formatDate(new Date().toISOString())}</p>
            {data.round.version_number != null && <p>Form Version: v{data.round.version_number}</p>}
            {periodText && <p>Period: {periodText}</p>}
          </div>
        </div>
        {(selectedDeptLabel || data.compare_round) && (
          <p className="dark:text-muted-foreground mt-2 text-xs text-slate-600">
            Applied filters:{" "}
            {[
              selectedDeptLabel ? `Department: ${selectedDeptLabel}` : null,
              data.compare_round ? `Compared with: ${data.compare_round.name}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </div>

      {/* Breadcrumb + Back to Form Rounds */}
      <nav
        aria-label="Breadcrumb"
        data-print-hide
        className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-muted-foreground"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Link
            href={`/survey-admin/${data.survey.survey_id}?tab=rounds`}
            className="inline-flex shrink-0 items-center gap-1 font-medium transition-colors hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            {tWork("backToRounds")}
          </Link>
          <ChevronRight className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
          <span className="truncate">{formTitle}</span>
          <ChevronRight className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
          <span className="truncate font-medium text-slate-900 dark:text-white">{data.round.name}</span>
        </div>
      </nav>

      {/* Screen Header */}
      <header
        data-print-hide
        className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-border dark:bg-card md:flex-row md:items-center md:justify-between"
      >
        <div className="min-w-0">
          <p lang={locale} className="text-xs font-medium text-slate-500 dark:text-muted-foreground">
            {formTitle}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[26px] sm:leading-tight">
              {data.round.name}
            </h1>
            <StatusIndicator
              label={roundStatusLabel}
              tone={ROUND_STATUS_TONE[data.round.status]}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-muted-foreground">
            {data.round.version_number != null && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Layers className="dark:text-muted-foreground h-3.5 w-3.5 text-slate-400" aria-hidden />
                v{data.round.version_number}
              </span>
            )}
            {periodText && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="dark:text-muted-foreground h-3.5 w-3.5 text-slate-400" aria-hidden />
                {periodText}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <ExportDropdown roundId={roundId} department={department || undefined} />
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="h-9 px-3 text-xs font-medium"
          >
            <Printer aria-hidden className="mr-1.5 h-3.5 w-3.5" />
            {tWork("printReportBtn")}
          </Button>
        </div>
      </header>

      {/* Filter Toolbar */}
      <div
        data-print-hide
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-border dark:bg-card"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {survey && survey.rounds.length > 1 && (
            <Select
              value={roundId}
              onValueChange={(nextId) => {
                if (nextId !== roundId) {
                  router.push(`/survey-admin/results/${nextId}?section=${activeSection}`);
                }
              }}
            >
              <SelectTrigger className="h-9 w-52 text-xs" aria-label={tWork("selectRound")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {survey.rounds.map((r) => (
                  <SelectItem key={r.round_id} value={r.round_id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {isExternal && (
            <Select
              value={department || NONE}
              onValueChange={(v) => {
                setDepartment(v === NONE ? "" : v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-60 text-xs" aria-label={tWork("allDepartments")}>
                <SelectValue placeholder={tWork("allDepartments")} />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value={NONE}>{tWork("allDepartments")}</SelectItem>
                {departmentOptions.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {otherRounds.length > 0 && (
            <Select
              value={compare || NONE}
              onValueChange={(v) => setCompare(v === NONE ? "" : v)}
            >
              <SelectTrigger className="h-9 w-52 text-xs" aria-label={tWork("compareWithLabel")}>
                <SelectValue placeholder={tWork("noComparison")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{tWork("noComparison")}</SelectItem>
                {otherRounds.map((r) => (
                  <SelectItem key={r.round_id} value={r.round_id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {(department || compare) && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDepartment("");
                setCompare("");
                setPage(1);
              }}
              className="dark:text-muted-foreground dark:hover:text-foreground h-9 px-2.5 text-xs text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              {tWork("resetFilters")}
            </Button>
          )}
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div
        data-print-hide
        className="border-b border-slate-200 dark:border-border"
      >
        <div
          role="tablist"
          aria-label={tWork("resultsSectionsLabel")}
          className="-mb-px flex gap-1 overflow-x-auto no-scrollbar"
        >
          {availableTabs.map((tab, idx) => {
            const active = activeSection === tab.id;
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                role="tab"
                type="button"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setSection(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                  active
                    ? "border-primary font-semibold text-primary"
                    : "dark:hover:border-border border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-muted-foreground dark:hover:text-foreground",
                )}
              >
                <TabIcon className="h-4 w-4 shrink-0" aria-hidden />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Privacy Suppression Gate */}
      {data.suppressed ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-5 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <Lock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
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
      ) : (
        <>
          {/* SUMMARY TAB */}
          {activeSection === "summary" && (
            <div className="flex flex-col gap-5">
              {isSurvey ? (
                <>
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <MetricCard
                      label={tWork("overallSatisfactionIndex")}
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
                      subtext={`${data.statements.length} statements`}
                      icon={BarChart3}
                    />
                    <MetricCard
                      label={tWork("kpiTotalResponses")}
                      value={data.responseCount.toLocaleString()}
                      subtext={channelText || undefined}
                      icon={MessageSquareText}
                    />
                    <MetricCard
                      label={tWork("needsAttention")}
                      value={lowest ? `${lowest.average} / ${data.scale.max}` : "—"}
                      subtext={lowest ? localizedBilingual(lowest.short ?? lowest.label, locale) : undefined}
                      icon={AlertTriangle}
                    />
                  </div>

                  {staffPct !== null && roundMeta?.eligible_staff && (
                    <SectionCard>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-foreground">
                          <Users className="h-4 w-4 text-primary" aria-hidden />
                          {tWork("staffParticipationTitle", { round: data.round.name })}
                        </span>
                        <span className="font-semibold tabular-nums text-primary">
                          {(roundMeta.participants ?? 0).toLocaleString()} / {roundMeta.eligible_staff.toLocaleString()} ({staffPct}%)
                        </span>
                      </div>
                      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${staffPct}%` }} />
                      </div>
                    </SectionCard>
                  )}

                  {/* Statement Rating Distribution */}
                  {data.statements.length > 0 && (
                    <SectionCard className="flex flex-col gap-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                            {tWork("ratingDistributionTitle")}
                          </h2>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
                            {tWork("ratingDistributionDesc")}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-8 self-start px-3 text-xs"
                          onClick={() => setShowTable((v) => !v)}
                          aria-pressed={showTable}
                          data-print-hide
                        >
                          {showTable ? tWork("showAsChart") : tWork("showAsTable")}
                        </Button>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-muted-foreground">
                        {levels.map((l, i) => (
                          <span key={l} className="inline-flex items-center gap-1.5">
                            <span
                              aria-hidden
                              className="h-3 w-3 rounded-sm"
                              style={{ background: SCALE_COLORS[i] }}
                            />
                            {l} · {localizedBilingual(data.scale.labels[l], locale)}
                          </span>
                        ))}
                      </div>

                      {showTable ? (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[680px] border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600 dark:border-border dark:bg-muted/50 dark:text-muted-foreground">
                                <th className="px-3 py-2 font-medium">Statement</th>
                                {levels.map((l) => (
                                  <th key={l} className="px-2 py-2 text-right font-medium">
                                    {l}
                                  </th>
                                ))}
                                <th className="px-2 py-2 text-right font-medium">n</th>
                                <th className="px-2 py-2 text-right font-medium">Avg</th>
                                <th className="px-3 py-2 text-right font-medium">Index</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-border">
                              {data.statements.map((s) => (
                                <tr key={s.key}>
                                  <th scope="row" className="px-3 py-2.5 text-left font-medium text-slate-900 dark:text-white">
                                    {localizedBilingual(s.short ?? s.label, locale)}
                                  </th>
                                  {s.percents.map((p, i) => (
                                    <td key={i} className="px-2 py-2.5 text-right tabular-nums text-slate-600 dark:text-muted-foreground">
                                      {p}%
                                    </td>
                                  ))}
                                  <td className="px-2 py-2.5 text-right tabular-nums">{s.n}</td>
                                  <td className="px-2 py-2.5 text-right font-semibold tabular-nums">
                                    {s.average ?? "—"}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                                    {s.index ?? "—"}%
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <div className="flex min-w-[660px] flex-col gap-2.5">
                            <div className="dark:text-muted-foreground grid grid-cols-[220px_minmax(0,1fr)_52px_52px_72px] gap-3 text-xs font-medium text-slate-500">
                              <span>Statement</span>
                              <span />
                              <span className="text-right">Avg</span>
                              <span className="text-right">Index</span>
                              <span className="text-right">
                                {data.compare_round ? `vs ${data.compare_round.name}` : ""}
                              </span>
                            </div>
                            {data.statements.map((s) => (
                              <div
                                key={s.key}
                                className="grid min-h-10 grid-cols-[220px_minmax(0,1fr)_52px_52px_72px] items-center gap-3"
                                data-print-keep
                              >
                                <span lang={locale} className="truncate text-xs font-medium text-slate-900 dark:text-white">
                                  {localizedBilingual(s.short ?? s.label, locale)}
                                </span>
                                <div
                                  className="flex h-6 gap-0.5"
                                  role="img"
                                  aria-label={`${localizedBilingual(s.short ?? s.label, locale)}: ${s.percents.map((p, i) => `${levels[i]}: ${p}%`).join(", ")}`}
                                >
                                  {s.percents.map((p, i) =>
                                    p > 0 ? (
                                      <div
                                        key={i}
                                        title={`${levels[i]} · ${localizedBilingual(data.scale.labels[levels[i]], locale)}: ${p}% (${s.counts[i]})`}
                                        className={cn(
                                          "flex min-w-0 items-center justify-center overflow-hidden whitespace-nowrap text-[11px] font-semibold tabular-nums",
                                          i === 0 && "rounded-l",
                                          i === s.percents.length - 1 && "rounded-r",
                                        )}
                                        style={{
                                          flex: `${p} 1 0`,
                                          background: SCALE_COLORS[i],
                                          color: SCALE_INK[i],
                                        }}
                                      >
                                        {p >= 8 ? `${p}%` : ""}
                                      </div>
                                    ) : null,
                                  )}
                                </div>
                                <span className="text-right text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {s.average ?? "—"}
                                </span>
                                <span className="text-right text-xs tabular-nums text-slate-600 dark:text-muted-foreground">
                                  {s.index ?? "—"}%
                                </span>
                                <span className="text-right text-xs">
                                  {data.compare_round ? <Change value={s.change} /> : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </SectionCard>
                  )}

                  {/* Breakdown by Group */}
                  {data.questions.choice.length > 0 && (
                    <SectionCard className="flex flex-col gap-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                          {tWork("breakdownByGroupTitle")}
                        </h2>
                        <div role="group" aria-label="Group by" className="flex flex-wrap gap-1.5" data-print-hide>
                          {data.questions.choice.map((q) => (
                            <button
                              key={q.key}
                              type="button"
                              aria-pressed={groupBy === q.key}
                              onClick={() => setGroupBy(q.key)}
                              className={cn(
                                "h-8 rounded-full border px-3 text-xs font-medium transition-colors",
                                groupBy === q.key
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "dark:hover:bg-accent border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-input dark:bg-card dark:text-muted-foreground",
                              )}
                            >
                              {localizedBilingual(q.label, locale)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {data.breakdown ? (
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-xs">
                            <thead>
                              <tr className="dark:text-muted-foreground border-b border-slate-200 text-left text-slate-500 dark:border-border">
                                <th className="py-2 font-medium">{localizedBilingual(data.breakdown.label, locale)}</th>
                                <th className="py-2 text-right font-medium">{tWork("colResponses")}</th>
                                <th className="py-2 text-right font-medium">Index</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-border">
                              {data.breakdown.groups
                                .filter((g) => g.n !== 0)
                                .map((g) => (
                                  <tr key={g.value ?? "none"}>
                                    <th scope="row" className="py-2.5 text-left font-medium text-slate-900 dark:text-white">
                                      {localizedBilingual(g.label, locale)}
                                    </th>
                                    {g.hidden ? (
                                      <td colSpan={2} className="py-2.5 text-right">
                                        <HiddenGroup group={g} />
                                      </td>
                                    ) : (
                                      <>
                                        <td className="py-2.5 text-right tabular-nums">{g.n}</td>
                                        <td className="py-2.5 text-right font-semibold tabular-nums">
                                          {g.index ?? "—"}%
                                        </td>
                                      </>
                                    )}
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="dark:text-muted-foreground text-xs text-slate-500">Select a group above.</p>
                      )}
                    </SectionCard>
                  )}
                </>
              ) : (
                /* General-Purpose Dynamic Form Summary */
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <MetricCard
                      label={tWork("kpiTotalResponses")}
                      value={data.responseCount.toLocaleString()}
                      subtext={channelText || undefined}
                      icon={MessageSquareText}
                    />
                    <MetricCard
                      label={tWork("kpiPublishedVersion")}
                      value={data.round.version_number != null ? `v${data.round.version_number}` : "—"}
                      icon={Layers}
                    />
                  </div>

                  {data.dynamicFieldSummaries && data.dynamicFieldSummaries.length > 0 ? (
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
                  ) : (
                    <EmptyState
                      icon={BarChart3}
                      title={tWork("noAnalyticsDataTitle")}
                      description={tWork("noAnalyticsDataDesc")}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {/* QUESTIONS / FIELD ANALYSIS TAB */}
          {activeSection === "questions" && (
            <div className="flex flex-col gap-5">
              {data.definition?.sections?.length ? (
                data.definition.sections.map((sec) => {
                  const secQuestions = sec.questions.filter(
                    (q: SurveyQuestion) => !SKIP_FIELD_TYPES.has(q.type) && !q.sensitive,
                  );
                  if (!secQuestions.length) return null;

                  return (
                    <SectionCard key={sec.key} className="flex flex-col gap-4">
                      <h2 lang={locale} className="text-[15px] font-semibold text-slate-900 dark:text-white">
                        {localizedBilingual(sec.title, locale)}
                      </h2>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {secQuestions.map((q, qIdx) => {
                          const dyn = summaryByKey.get(q.key);
                          if (dyn) {
                            return (
                              <FieldSummaryCard
                                key={q.key}
                                item={dyn}
                                locale={locale}
                                totalResponses={data.responseCount}
                                questionNumber={qIdx + 1}
                              />
                            );
                          }
                          const st = statementByKey.get(q.key);
                          if (st) {
                            return (
                              <div
                                key={q.key}
                                className="rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-border dark:bg-card"
                              >
                                <div className="mb-2 flex items-start justify-between gap-2">
                                  <span lang={locale} className="font-semibold text-slate-900 dark:text-white">
                                    {qIdx + 1}. {localizedBilingual(st.label, locale)}
                                  </span>
                                  <span className="dark:text-muted-foreground shrink-0 tabular-nums text-slate-500">n = {st.n}</span>
                                </div>
                                <div className="flex items-center justify-between text-slate-600 dark:text-muted-foreground">
                                  <span>Index: <strong className="tabular-nums text-primary">{st.index ?? "—"}%</strong></span>
                                  <span>Avg: <strong className="tabular-nums">{st.average ?? "—"} / {data.scale.max}</strong></span>
                                </div>
                                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-muted">
                                  <div className="h-full rounded-full bg-primary" style={{ width: `${st.index ?? 0}%` }} />
                                </div>
                              </div>
                            );
                          }
                          return null;
                        })}
                      </div>
                    </SectionCard>
                  );
                })
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(data.dynamicFieldSummaries ?? []).map((item, idx) => (
                    <FieldSummaryCard
                      key={item.key}
                      item={item}
                      locale={locale}
                      totalResponses={data.responseCount}
                      questionNumber={idx + 1}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* DEPARTMENTS TAB */}
          {activeSection === "departments" && (
            <DepartmentComparisonSection data={data} locale={locale} />
          )}

          {/* COMMENTS TAB */}
          {activeSection === "comments" && data.questions.text.length > 0 && (
            <SectionCard className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                  {tWork("writtenAnswersTitle")}
                </h2>
                <label className="relative w-full sm:w-64" data-print-hide>
                  <span className="sr-only">{tWork("searchAnswersPlaceholder")}</span>
                  <Search aria-hidden className="dark:text-muted-foreground pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={tWork("searchAnswersPlaceholder")}
                    className="h-9 pl-9 text-xs"
                  />
                </label>
              </div>

              <div role="tablist" aria-label="Text questions" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-border">
                {data.questions.text.map((q) => (
                  <button
                    key={q.key}
                    type="button"
                    role="tab"
                    aria-selected={textQuestion === q.key}
                    onClick={() => {
                      setQuestion(q.key);
                      setPage(1);
                    }}
                    className={cn(
                      "-mb-px max-w-full truncate border-b-2 px-3 py-2 text-left text-xs font-medium",
                      textQuestion === q.key
                        ? "border-primary font-semibold text-primary"
                        : "dark:hover:text-foreground border-transparent text-slate-600 hover:text-slate-900 dark:text-muted-foreground",
                    )}
                  >
                    {localizedBilingual(q.label, locale)}
                  </button>
                ))}
              </div>

              <div aria-busy={answersLoading} className="divide-y divide-slate-100 dark:divide-border">
                {answers?.data.length === 0 && (
                  <p className="dark:text-muted-foreground py-6 text-center text-xs text-slate-500">
                    {search ? tWork("noMatchingAnswers") : tWork("noWrittenAnswers")}
                  </p>
                )}
                {answers?.data.map((a, i) => (
                  <div key={`${page}-${i}`} className="flex flex-col gap-1 py-3" data-print-keep>
                    <p className="m-0 whitespace-pre-line text-sm leading-relaxed text-slate-900 dark:text-foreground">
                      {a.text}
                    </p>
                    <span className="dark:text-muted-foreground text-xs text-slate-500">
                      {[
                        locale === "am" ? a.department?.name_am || a.department?.name : a.department?.name,
                        a.period,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                ))}
              </div>

              {answers && answers.meta.totalPages > 1 && (
                <div className="dark:text-muted-foreground flex items-center justify-between gap-3 pt-2 text-xs text-slate-500" data-print-hide>
                  <span className="tabular-nums">
                    {tWork("pageOf", { page: answers.meta.page, totalPages: answers.meta.totalPages })} · {answers.meta.total}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 px-3 text-xs"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      {tWork("previousBtn")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 px-3 text-xs"
                      disabled={page >= answers.meta.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {tWork("nextBtn")}
                    </Button>
                  </div>
                </div>
              )}
            </SectionCard>
          )}

          {/* COMPARISON TAB */}
          {activeSection === "comparison" && (
            <SectionCard className="flex flex-col gap-4">
              {!data.compare_round ? (
                <EmptyState
                  icon={GitCompare}
                  title={tWork("selectCompareRoundTitle")}
                  description={tWork("selectCompareRoundDesc")}
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                        {data.round.name} vs {data.compare_round.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
                        {tWork("comparisonDesc")}
                      </p>
                    </div>
                    {data.overall?.change !== undefined && (
                      <div className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-border">
                        Overall: <Change value={data.overall.change} />
                      </div>
                    )}
                  </div>

                  {data.statements.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600 dark:border-border dark:bg-muted/50 dark:text-muted-foreground">
                            <th className="px-3 py-2.5 font-medium">Statement</th>
                            <th className="px-3 py-2.5 text-right font-medium">{data.compare_round.name}</th>
                            <th className="px-3 py-2.5 text-right font-medium">{data.round.name}</th>
                            <th className="px-3 py-2.5 text-right font-medium">Difference</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-border">
                          {data.statements.map((s) => {
                            const prevIdx =
                              s.index !== null && s.change !== null && s.change !== undefined
                                ? s.index - s.change
                                : null;
                            return (
                              <tr key={s.key}>
                                <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                                  {localizedBilingual(s.short ?? s.label, locale)}
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-slate-600 dark:text-muted-foreground">
                                  {prevIdx !== null ? `${prevIdx}%` : "—"}
                                </td>
                                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {s.index !== null ? `${s.index}%` : "—"}
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <Change value={s.change} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="dark:text-muted-foreground text-xs text-slate-500">
                      Statement-level comparison is unavailable for this round (either no compatible statements exist or the comparison round is suppressed).
                    </p>
                  )}
                </>
              )}
            </SectionCard>
          )}
        </>
      )}
      {data && <ResourceActivityHistory type="round" id={roundId} />}
    </div>
  );
}
