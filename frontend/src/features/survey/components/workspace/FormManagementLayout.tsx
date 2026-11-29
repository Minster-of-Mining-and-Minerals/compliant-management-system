"use client";

import { ResourceActivityHistory } from "@/features/audit/ResourceActivityHistory";

import { useRef, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowLeft,
  BarChart3,
  ChevronRight,
  ClipboardList,
  Copy,
  Eye,
  FileSpreadsheet,
  Inbox,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings,
  Share2,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import { usePermissions } from "@/hooks/usePermissions";
import { useDuplicateSurveyMutation, useListSurveysQuery } from "@/redux/api/surveyApi";
import type { SurveyListItem } from "@/redux/types/survey";
import { cn } from "@/lib/utils";
import { getFormStatus, getFormType } from "../dashboard/formHelpers";
import NewRoundDialog from "../dashboard/NewRoundDialog";
import PreviewFormDialog from "../dashboard/PreviewFormDialog";
import AcceptResponsesCard from "./AcceptResponsesCard";
import FormAnalyticsTab from "./FormAnalyticsTab";
import FormDistributionTab from "./FormDistributionTab";
import FormOverviewTab from "./FormOverviewTab";
import FormResponsesTab from "./FormResponsesTab";
import FormRoundsTab from "./FormRoundsTab";
import FormSettingsTab from "./FormSettingsTab";
import { ErrorState } from "./shared";

export type WorkspaceTab =
  | "overview"
  | "rounds"
  | "responses"
  | "analytics"
  | "distribution"
  | "settings";

const VALID_TABS = new Set<WorkspaceTab>([
  "overview",
  "rounds",
  "responses",
  "analytics",
  "distribution",
  "settings",
]);

function FormTypeIcon({ survey }: { survey: SurveyListItem }) {
  const code = survey.code.toLowerCase();
  if (code.includes("inspection")) return <Wrench className="h-5 w-5" aria-hidden />;
  if (code.includes("incident")) return <ShieldAlert className="h-5 w-5" aria-hidden />;
  if (getFormType(survey) === "survey") return <ClipboardList className="h-5 w-5" aria-hidden />;
  return <FileSpreadsheet className="h-5 w-5" aria-hidden />;
}

export default function FormManagementLayout({ surveyId }: { surveyId: string }) {
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tWork = useTranslations("SurveyAdmin.workspace");
  const tStatus = useTranslations("SurveyAdmin.status");
  const tActions = useTranslations("SurveyAdmin.actions");
  const tFilters = useTranslations("SurveyAdmin.filters");

  const { can } = usePermissions();
  const canManage = can("SURVEY:MANAGE");
  const canViewResults = can("SURVEY:VIEW_RESULTS");

  const { data: surveys = [], isLoading, isError, refetch } = useListSurveysQuery();
  const [duplicateForm] = useDuplicateSurveyMutation();

  const rawTab = searchParams.get("tab") as WorkspaceTab | null;
  const activeTab: WorkspaceTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : "overview";

  const [previewOpen, setPreviewOpen] = useState(false);
  const [newRoundOpen, setNewRoundOpen] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const survey = surveys.find((s) => s.survey_id === surveyId);
  useBreadcrumbTitleEffect(survey?.title, surveyId);

  const setTab = (tab: WorkspaceTab) => {
    router.replace(`/survey-admin/${surveyId}?tab=${tab}`, { scroll: false });
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 sm:p-6" aria-busy="true">
        <div className="h-4 w-44 animate-pulse rounded bg-slate-200 dark:bg-muted" />
        <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
        <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
        <div className="h-10 animate-pulse rounded-lg bg-slate-200/70 dark:bg-muted/70" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
      </div>
    );
  }

  if (isError || !survey) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4 sm:p-6">
        <Link
          href="/survey-admin"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-muted-foreground dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {tWork("backToForms")}
        </Link>
        <ErrorState
          message={tWork("formNotFound")}
          retryLabel={tWork("tryAgain")}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const status = getFormStatus(survey);
  const title = locale === "am" ? survey.title_am || survey.title : survey.title;
  const audienceLabel =
    survey.audience === "internal"
      ? tFilters("audienceInternal")
      : tFilters("audienceExternal");

  const tabs: { id: WorkspaceTab; label: string; icon: typeof LayoutGrid }[] = [
    { id: "overview", label: tWork("overview"), icon: LayoutGrid },
    { id: "rounds", label: tWork("rounds"), icon: Layers },
    { id: "responses", label: tWork("responses"), icon: Inbox },
    { id: "analytics", label: tWork("analytics"), icon: BarChart3 },
    { id: "distribution", label: tWork("distribution"), icon: Share2 },
    { id: "settings", label: tWork("settings"), icon: Settings },
  ];

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    else return;

    e.preventDefault();
    const nextTab = tabs[nextIdx];
    setTab(nextTab.id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 sm:p-6">
      {/* Layer 1: Compact Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500 dark:text-muted-foreground">
        <Link
          href="/survey-admin"
          className="inline-flex shrink-0 items-center gap-1 font-medium transition-colors hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          {tWork("backToForms")}
        </Link>
        <ChevronRight className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
        <span className="truncate font-medium text-slate-900 dark:text-foreground">{title}</span>
      </nav>

      {/* Layer 2: Form Identity & Primary Actions */}
      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-border dark:bg-card md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 dark:border-input dark:bg-muted dark:text-foreground">
            <FormTypeIcon survey={survey} />
          </span>
          <div className="min-w-0 flex-1">
            <h1
              lang={locale}
              className="break-words text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[26px] sm:leading-tight"
            >
              {title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-muted-foreground">
              <span>{audienceLabel}</span>
              <span aria-hidden className="text-slate-300 dark:text-muted-foreground">·</span>
              <span className="font-mono tabular-nums">v{survey.latest_version}</span>
              <span aria-hidden className="text-slate-300 dark:text-muted-foreground">·</span>
              <span className="font-medium text-slate-700 dark:text-muted-foreground">
                {tStatus(status)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setPreviewOpen(true)}
            className="h-9 px-3 text-xs font-medium"
          >
            <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            {tActions("preview")}
          </Button>
          {canManage && (
            <>
              <Link
                href={`/survey-admin/editor/${survey.survey_id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                {tActions("editForm")}
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 w-9 p-0"
                    aria-label={tWork("moreActions")}
                    title={tWork("moreActions")}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {survey.collection_mode !== "continuous" && (
                    <DropdownMenuItem
                      onClick={() => setNewRoundOpen(true)}
                      className="gap-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {tActions("newRound")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={async () => {
                      try {
                        await duplicateForm(survey.survey_id).unwrap();
                        toast.success(tWork("duplicatedSuccess"));
                      } catch {
                        toast.error(tWork("duplicatedError"));
                      }
                    }}
                    className="gap-2 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {tActions("duplicate")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </header>

      {/* Layer 3: Collection Status & Activation Control */}
      <AcceptResponsesCard survey={survey} canManage={canManage} />

      {/* Layer 4: Sticky Tab Navigation & Content */}
      <div className="dark:supports-[backdrop-filter]:bg-muted/80 sticky top-0 z-10 -mx-4 border-b border-slate-200 bg-slate-50/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-slate-50/80 dark:border-border dark:bg-background/95 sm:-mx-6 sm:px-6">
        <div
          role="tablist"
          aria-label={tWork("tabsLabel")}
          className="-mb-px flex gap-1 overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab, idx) => {
            const active = activeTab === tab.id;
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`workspace-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={active}
                aria-controls={`workspace-panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                  active
                    ? "border-primary font-semibold text-primary"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-muted-foreground dark:hover:border-input dark:hover:text-foreground",
                )}
              >
                <TabIcon className="h-4 w-4 shrink-0" aria-hidden />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        id={`workspace-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`workspace-tab-${activeTab}`}
        className="pt-1"
      >
        {activeTab === "overview" && (
          <div className="space-y-4">
            <FormOverviewTab survey={survey} onNavigateTab={setTab} />
            <ResourceActivityHistory type="form" id={survey.survey_id} />
          </div>
        )}
        {activeTab === "rounds" && (
          <FormRoundsTab survey={survey} canManage={canManage} canViewResults={canViewResults} />
        )}
        {activeTab === "responses" && (
          <FormResponsesTab survey={survey} canViewResults={canViewResults} />
        )}
        {activeTab === "analytics" && (
          <FormAnalyticsTab survey={survey} canViewResults={canViewResults} />
        )}
        {activeTab === "distribution" && (
          <FormDistributionTab survey={survey} canManage={canManage} />
        )}
        {activeTab === "settings" && (
          <FormSettingsTab survey={survey} canManage={canManage} />
        )}
      </div>

      <PreviewFormDialog
        surveyId={previewOpen ? survey.survey_id : null}
        onClose={() => setPreviewOpen(false)}
      />
      <NewRoundDialog
        survey={newRoundOpen ? survey : null}
        onClose={() => setNewRoundOpen(false)}
      />
    </div>
  );
}
