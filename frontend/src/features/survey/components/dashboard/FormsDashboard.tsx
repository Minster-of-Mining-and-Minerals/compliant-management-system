"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useDuplicateSurveyMutation,
  useListSurveysQuery,
  useToggleArchiveSurveyMutation,
} from "@/redux/api/surveyApi";
import type { SurveyListItem } from "@/redux/types/survey";
import VersionHistoryDialog from "../VersionHistoryDialog";
import CreateFormDialog from "./CreateFormDialog";
import FormFilters, { type SortOption, type StatusTab } from "./FormFilters";
import FormGridView from "./FormGridView";
import FormsDashboardHeader from "./FormsDashboardHeader";
import FormsDataTable from "./FormsDataTable";
import FormSummaryCards from "./FormSummaryCards";
import NewRoundDialog from "./NewRoundDialog";
import PreviewFormDialog from "./PreviewFormDialog";
import { StartAcceptingDialog, StopAcceptingDialog } from "./AcceptResponsesDialogs";
import { getFormStatus, getFormType, getOpenRound, getTotalResponses } from "./formHelpers";

const PAGE_SIZE = 10;

export default function FormsDashboard() {
  const t = useTranslations("SurveyAdmin");
  const tTable = useTranslations("SurveyAdmin.table");
  const tConfirm = useTranslations("SurveyAdmin.confirm");

  const { can } = usePermissions();
  const canManage = can("SURVEY:MANAGE");

  const { data: surveys = [], isLoading, isError, refetch } = useListSurveysQuery();
  const [duplicateForm] = useDuplicateSurveyMutation();
  const [toggleArchive, { isLoading: archiving }] = useToggleArchiveSurveyMutation();

  // Filter & view state
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [search, setSearch] = useState("");
  const [audience, setAudience] = useState("all");
  const [formType, setFormType] = useState("all");
  const [dateRange, setDateRange] = useState("all");
  const [sort, setSort] = useState<SortOption>("updated");
  const [view, setView] = useState<"table" | "grid">("table");
  const [page, setPage] = useState(1);

  // Dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [newRoundFor, setNewRoundFor] = useState<SurveyListItem | null>(null);
  const [startAcceptingFor, setStartAcceptingFor] = useState<SurveyListItem | null>(null);
  const [stopAcceptingFor, setStopAcceptingFor] = useState<SurveyListItem | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<SurveyListItem | null>(null);

  const counts = useMemo<Record<StatusTab, number>>(() => {
    const c: Record<StatusTab, number> = { all: surveys.length, active: 0, draft: 0, archived: 0 };
    for (const s of surveys) c[getFormStatus(s)] += 1;
    return c;
  }, [surveys]);

  // "Created in the last N days" is measured from when the page was opened
  const [now] = useState(() => Date.now());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const daysMs =
      dateRange === "7d" ? 7 * 864e5 : dateRange === "30d" ? 30 * 864e5 : dateRange === "90d" ? 90 * 864e5 : 0;

    const list = surveys.filter((s) => {
      if (statusTab !== "all" && getFormStatus(s) !== statusTab) return false;
      if (audience !== "all" && s.audience !== audience) return false;
      if (formType !== "all" && getFormType(s) !== formType) return false;
      if (daysMs && s.created_at && now - new Date(s.created_at).getTime() > daysMs) return false;
      if (q) {
        const hay = `${s.title} ${s.title_am ?? ""} ${s.code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      if (sort === "responses") return getTotalResponses(b) - getTotalResponses(a);
      if (sort === "rounds") return b.rounds.length - a.rounds.length;
      const ta = a.updated_at ? new Date(a.updated_at).getTime() : 0;
      const tb = b.updated_at ? new Date(b.updated_at).getTime() : 0;
      return tb - ta;
    });
  }, [surveys, statusTab, audience, formType, dateRange, search, sort, now]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const callbacks = {
    onPreview: (s: SurveyListItem) => setPreviewId(s.survey_id),
    onDuplicate: async (s: SurveyListItem) => {
      try {
        await duplicateForm(s.survey_id).unwrap();
        toast.success(`Duplicated "${s.title}".`);
      } catch {
        toast.error("Could not duplicate form.");
      }
    },
    onNewRound: (s: SurveyListItem) => setNewRoundFor(s),
    onStartAccepting: (s: SurveyListItem) => setStartAcceptingFor(s),
    onStopAccepting: (s: SurveyListItem) => setStopAcceptingFor(s),
    onVersionHistory: (s: SurveyListItem) => setHistoryFor(s.survey_id),
    onArchiveToggle: (s: SurveyListItem) => setArchiveTarget(s),
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await toggleArchive({
        surveyId: archiveTarget.survey_id,
        is_active: !archiveTarget.is_active,
      }).unwrap();
      toast.success(archiveTarget.is_active ? "Form archived." : "Form restored.");
      setArchiveTarget(null);
    } catch {
      toast.error("Could not update form status.");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 sm:p-6">
      <FormsDashboardHeader canManage={canManage} onCreateClick={() => setCreateOpen(true)} />

      <FormSummaryCards surveys={surveys} loading={isLoading} />

      <FormFilters
        statusTab={statusTab}
        onStatusTabChange={(tab) => { setStatusTab(tab); setPage(1); }}
        counts={counts}
        search={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        audience={audience}
        onAudienceChange={(v) => { setAudience(v); setPage(1); }}
        formType={formType}
        onFormTypeChange={(v) => { setFormType(v); setPage(1); }}
        dateRange={dateRange}
        onDateRangeChange={(v) => { setDateRange(v); setPage(1); }}
        sort={sort}
        onSortChange={setSort}
        view={view}
        onViewChange={setView}
      />

      {isLoading && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-border dark:bg-card">
          <div className="h-10 w-full animate-pulse rounded bg-slate-100 dark:bg-muted" />
          <div className="h-14 w-full animate-pulse rounded bg-slate-100 dark:bg-muted" />
          <div className="h-14 w-full animate-pulse rounded bg-slate-100 dark:bg-muted" />
        </div>
      )}

      {isError && (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-slate-200 bg-white p-6 dark:border-border dark:bg-card">
          <span className="text-sm font-semibold text-slate-900 dark:text-foreground">{t("loadError")}</span>
          <Button type="button" variant="outline" onClick={() => refetch()}>
            {t("tryAgain")}
          </Button>
        </div>
      )}

      {!isLoading && !isError && paged.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-input dark:bg-card">
          <FileSearch className="dark:text-muted-foreground h-8 w-8 text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{tTable("emptyTitle")}</h3>
          <p className="dark:text-muted-foreground text-xs text-slate-500">{tTable("emptyDescription")}</p>
        </div>
      )}

      {!isLoading && !isError && paged.length > 0 && (
        <>
          {view === "table" ? (
            <FormsDataTable surveys={paged} canManage={canManage} callbacks={callbacks} />
          ) : (
            <FormGridView surveys={paged} canManage={canManage} callbacks={callbacks} />
          )}

          {totalPages > 1 && (
            <div className="dark:text-muted-foreground flex items-center justify-between text-xs text-slate-600">
              <span>
                {tTable("showing", {
                  from: (safePage - 1) * PAGE_SIZE + 1,
                  to: Math.min(safePage * PAGE_SIZE, filtered.length),
                  total: filtered.length,
                })}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="h-8 px-3 text-xs"
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 px-3 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Dialogs */}
      <CreateFormDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <NewRoundDialog survey={newRoundFor} onClose={() => setNewRoundFor(null)} />
      <StartAcceptingDialog survey={startAcceptingFor} onClose={() => setStartAcceptingFor(null)} />
      <StopAcceptingDialog survey={stopAcceptingFor} onClose={() => setStopAcceptingFor(null)} />
      <PreviewFormDialog surveyId={previewId} onClose={() => setPreviewId(null)} />
      <VersionHistoryDialog open={Boolean(historyFor)} onClose={() => setHistoryFor(null)} surveyId={historyFor ?? ""} />

      <Dialog open={Boolean(archiveTarget)} onOpenChange={(o) => !o && !archiving && setArchiveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {archiveTarget?.is_active
                ? tConfirm("archiveTitle", { name: archiveTarget.title })
                : tConfirm("restoreTitle", { name: archiveTarget?.title ?? "" })}
            </DialogTitle>
            <DialogDescription>
              {archiveTarget?.is_active ? tConfirm("archiveDesc") : tConfirm("restoreDesc")}
            </DialogDescription>
          </DialogHeader>
          {archiveTarget?.is_active && getOpenRound(archiveTarget) && (
            <div className="dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-300 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Warning: Round <strong>{getOpenRound(archiveTarget)?.name}</strong> is currently open. Archiving will close it and stop accepting responses immediately.
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setArchiveTarget(null)} disabled={archiving}>
              {tConfirm("cancel")}
            </Button>
            <Button type="button" onClick={confirmArchive} disabled={archiving} className="bg-primary text-primary-foreground">
              {tConfirm("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
