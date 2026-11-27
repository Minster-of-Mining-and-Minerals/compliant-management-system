"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  BarChart3,
  Clock,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Radio,
  Search,
  Users,
  X,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useUpdateSurveyRoundStatusMutation } from "@/redux/api/surveyApi";
import type { RoundStatus, SurveyListItem, SurveyRoundSummary } from "@/redux/types/survey";
import { formatDate } from "@/utils/date";
import { downloadSurveyExport } from "../../downloadSurveyExport";
import NewRoundDialog from "../dashboard/NewRoundDialog";
import { getOpenRound } from "../dashboard/formHelpers";
import {
  EmptyState,
  SectionCard,
  StatusIndicator,
  TabHeader,
  type SemanticTone,
} from "./shared";

const STATUS_CONFIG: Record<RoundStatus, { tone: SemanticTone; icon: typeof Radio }> = {
  open: { tone: "success", icon: Radio },
  closed: { tone: "neutral", icon: Lock },
  draft: { tone: "warning", icon: Pencil },
};

type RoundSort = "newest" | "oldest" | "responses_desc" | "name_asc";
const PAGE_SIZE = 10;

export default function FormRoundsTab({
  survey,
  canManage,
  canViewResults,
}: {
  survey: SurveyListItem;
  canManage: boolean;
  canViewResults: boolean;
}) {
  const tConfirm = useTranslations("SurveyAdmin.confirm");
  const tStatus = useTranslations("SurveyAdmin.status");
  const tActions = useTranslations("SurveyAdmin.actions");
  const tWork = useTranslations("SurveyAdmin.workspace");
  const [updateStatus, { isLoading: changingStatus }] = useUpdateSurveyRoundStatusMutation();
  const [newRoundOpen, setNewRoundOpen] = useState(false);
  const [closing, setClosing] = useState<SurveyRoundSummary | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<RoundSort>("newest");
  const [page, setPage] = useState(1);

  const [now] = useState(() => Date.now());
  const openRound = getOpenRound(survey);
  const isContinuous = survey.collection_mode === "continuous";

  const statusLabel = (s: RoundStatus) =>
    s === "open" ? tStatus("roundOpen") : s === "closed" ? tStatus("roundClosed") : tStatus("roundDraft");

  const daysRemaining = useMemo(() => {
    if (!openRound?.closes_at) return null;
    const diff = new Date(openRound.closes_at).getTime() - now;
    if (diff <= 0) return null;
    return Math.ceil(diff / 86_400_000);
  }, [openRound, now]);

  const activeStaffPct = useMemo(() => {
    if (survey.audience !== "internal" || !openRound?.eligible_staff || openRound.eligible_staff <= 0) {
      return null;
    }
    return Math.min(100, Math.round(((openRound.participants ?? 0) / openRound.eligible_staff) * 100));
  }, [openRound, survey.audience]);

  const filteredRounds = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = survey.rounds.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q && !r.name.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "oldest") return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === "responses_desc") return b.responses - a.responses;
      if (sortBy === "name_asc") return a.name.localeCompare(b.name);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [survey.rounds, search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredRounds.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRounds = filteredRounds.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const changeStatus = async (round: SurveyRoundSummary, status: "open" | "closed") => {
    try {
      await updateStatus({ roundId: round.round_id, status }).unwrap();
      toast.success(
        status === "open"
          ? tWork("roundOpenedSuccess", { name: round.name })
          : tWork("roundClosedSuccess", { name: round.name }),
      );
      setClosing(null);
    } catch (err) {
      toast.error(
        (err as { data?: { message?: string } })?.data?.message || tWork("roundStatusError"),
      );
    }
  };

  const handleExport = async (roundId: string, format: "xlsx" | "csv" | "json") => {
    try {
      await downloadSurveyExport(roundId, { format });
    } catch {
      toast.error(`Could not generate ${format.toUpperCase()} export`);
    }
  };

  const formatPeriod = (r: SurveyRoundSummary) => {
    if (!r.opens_at && !r.closes_at) return "—";
    if (r.opens_at && r.closes_at) return `${formatDate(r.opens_at)} – ${formatDate(r.closes_at)}`;
    if (r.opens_at) return `${tWork("opensLabel")} ${formatDate(r.opens_at)}`;
    return `${tWork("closesLabel")} ${formatDate(r.closes_at!)}`;
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Section Header */}
      <TabHeader
        title={isContinuous ? tWork("collectionHistoryTitle") : tWork("collectionRoundsTitle")}
        description={isContinuous ? tWork("collectionHistoryDesc") : tWork("collectionRoundsDesc")}
        actions={
          canManage && !isContinuous ? (
            <Button
              type="button"
              onClick={() => setNewRoundOpen(true)}
              className="h-9 bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              {tWork("newRoundBtn")}
            </Button>
          ) : undefined
        }
      />

      {/* 2. Current Active Collection Round */}
      {openRound && (
        <SectionCard className="flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusIndicator label={tWork("currentlyCollecting")} tone="success" />
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                  {isContinuous ? tWork("activeContinuous") : openRound.name}
                </h3>
                {openRound.version_number != null && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:bg-muted dark:text-muted-foreground">
                    v{openRound.version_number}
                  </span>
                )}
              </div>

              <dl className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <dt className="dark:text-muted-foreground text-slate-500">{tWork("colResponses")}:</dt>
                  <dd className="font-semibold tabular-nums text-slate-900 dark:text-white">
                    {openRound.responses.toLocaleString()}
                  </dd>
                </div>
                {openRound.opens_at && (
                  <div className="flex items-center gap-1.5">
                    <dt className="dark:text-muted-foreground text-slate-500">{tWork("opensLabel")}:</dt>
                    <dd className="tabular-nums">{formatDate(openRound.opens_at)}</dd>
                  </div>
                )}
                {openRound.closes_at && (
                  <div className="flex items-center gap-1.5">
                    <dt className="dark:text-muted-foreground text-slate-500">{tWork("closesLabel")}:</dt>
                    <dd className="tabular-nums">{formatDate(openRound.closes_at)}</dd>
                  </div>
                )}
                {daysRemaining !== null && (
                  <div className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                    <Clock className="h-3.5 w-3.5" aria-hidden />
                    <dd className="tabular-nums">
                      {tWork("daysRemaining", { count: daysRemaining })}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {canViewResults && (
                <Link
                  href={`/survey-admin/results/${openRound.round_id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden />
                  {tWork("viewResults")}
                </Link>
              )}
              {canManage && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={changingStatus}
                  onClick={() => setClosing(openRound)}
                  className="h-9 text-xs font-medium"
                >
                  {tWork("closeRoundBtn")}
                </Button>
              )}
            </div>
          </div>

          {activeStaffPct !== null && openRound.eligible_staff && (
            <div className="border-t border-slate-100 pt-3 dark:border-border">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-muted-foreground">
                  <Users className="h-3.5 w-3.5 text-primary" aria-hidden />
                  {(openRound.participants ?? 0).toLocaleString()} of {openRound.eligible_staff.toLocaleString()} staff
                </span>
                <span className="font-semibold tabular-nums text-primary">{activeStaffPct}%</span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={activeStaffPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-muted"
              >
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${activeStaffPct}%` }}
                />
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* 3. Collection History Toolbar & Table */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full sm:max-w-xs">
              <Search className="dark:text-muted-foreground pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  isContinuous ? tWork("searchHistoryPlaceholder") : tWork("searchRoundsPlaceholder")
                }
                aria-label={
                  isContinuous ? tWork("searchHistoryPlaceholder") : tWork("searchRoundsPlaceholder")
                }
                className="h-9 pl-9 pr-8 text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label={tWork("clearSearch")}
                  className="dark:text-muted-foreground absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-36 text-xs" aria-label={tWork("filterByStatus")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tWork("allStatuses")}</SelectItem>
                <SelectItem value="open">{tStatus("roundOpen")}</SelectItem>
                <SelectItem value="draft">{tStatus("roundDraft")}</SelectItem>
                <SelectItem value="closed">{tStatus("roundClosed")}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={(v) => setSortBy(v as RoundSort)}>
              <SelectTrigger className="h-9 w-40 text-xs" aria-label={tWork("sortRounds")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">{tWork("sortNewest")}</SelectItem>
                <SelectItem value="oldest">{tWork("sortOldest")}</SelectItem>
                <SelectItem value="responses_desc">{tWork("sortMostResponses")}</SelectItem>
                <SelectItem value="name_asc">{tWork("sortNameAsc")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {survey.rounds.length === 0 ? (
          <EmptyState
            icon={Layers}
            title={tWork("noRoundsYet")}
            description={tWork("noRoundsDesc")}
            action={
              canManage && !isContinuous ? (
                <Button
                  type="button"
                  onClick={() => setNewRoundOpen(true)}
                  className="h-9 bg-primary text-xs text-primary-foreground"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  {tWork("newRoundBtn")}
                </Button>
              ) : undefined
            }
          />
        ) : filteredRounds.length === 0 ? (
          <EmptyState
            icon={Search}
            title={tWork("noMatchingRounds")}
            description={tWork("noMatchingFiltersDesc")}
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setPage(1);
                }}
                className="h-8 text-xs"
              >
                {tWork("resetFilters")}
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-xs font-medium text-slate-600 dark:border-border dark:bg-muted/50 dark:text-muted-foreground">
                      <th className="px-4 py-3">
                        {isContinuous ? tWork("colCollectionPeriod") : tWork("colRoundName")}
                      </th>
                      <th className="px-4 py-3">{tWork("colCollectionPeriod")}</th>
                      <th className="px-4 py-3">{tWork("colStatus")}</th>
                      <th className="px-4 py-3">{tWork("colVersion")}</th>
                      <th className="px-4 py-3 text-right">{tWork("colResponses")}</th>
                      <th className="px-4 py-3 text-right">{tWork("colActions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-border">
                    {pagedRounds.map((round) => {
                      const cfg = STATUS_CONFIG[round.status];
                      return (
                        <tr
                          key={round.round_id}
                          className="h-14 transition-colors hover:bg-slate-50/70 dark:hover:bg-muted/40"
                        >
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                            {canViewResults ? (
                              <Link
                                href={`/survey-admin/results/${round.round_id}`}
                                className="hover:text-primary hover:underline dark:hover:text-foreground"
                              >
                                {round.name}
                              </Link>
                            ) : (
                              round.name
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-slate-600 dark:text-muted-foreground">
                            {formatPeriod(round)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusIndicator
                              label={statusLabel(round.status)}
                              tone={cfg.tone}
                              icon={cfg.icon}
                            />
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600 dark:text-muted-foreground">
                            {round.version_number != null ? `v${round.version_number}` : "—"}
                          </td>
                          <td className="px-4 py-3 text-right text-xs font-medium tabular-nums text-slate-700 dark:text-muted-foreground">
                            {survey.audience === "internal" && round.eligible_staff
                              ? `${(round.participants ?? 0).toLocaleString()} / ${round.eligible_staff.toLocaleString()}`
                              : round.responses.toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              {canViewResults && (
                                <Link
                                  href={`/survey-admin/results/${round.round_id}`}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-input dark:bg-card dark:text-foreground dark:hover:bg-muted"
                                >
                                  <BarChart3 className="h-3.5 w-3.5 text-primary dark:text-muted-foreground" aria-hidden />
                                  {tWork("resultsLink")}
                                </Link>
                              )}
                              {(canViewResults || canManage) && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      disabled={changingStatus}
                                      className="h-8 w-8 p-0"
                                      aria-label={tWork("roundActions")}
                                    >
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-44">
                                    {canViewResults && (
                                      <>
                                        <DropdownMenuItem asChild className="gap-2 text-xs">
                                          <Link href={`/survey-admin/results/${round.round_id}`}>
                                            <BarChart3 className="h-3.5 w-3.5" />
                                            {tWork("viewResults")}
                                          </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                          onClick={() => handleExport(round.round_id, "xlsx")}
                                          className="gap-2 text-xs"
                                        >
                                          <FileSpreadsheet className="dark:text-emerald-300 h-3.5 w-3.5 text-emerald-600" />
                                          {tActions("exportExcel")}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                          onClick={() => handleExport(round.round_id, "csv")}
                                          className="gap-2 text-xs"
                                        >
                                          <FileText className="dark:text-sky-300 h-3.5 w-3.5 text-sky-600" />
                                          {tActions("exportCsv")}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                          onClick={() => handleExport(round.round_id, "json")}
                                          className="gap-2 text-xs"
                                        >
                                          <FileJson className="dark:text-amber-300 h-3.5 w-3.5 text-amber-600" />
                                          {tActions("exportJson")}
                                        </DropdownMenuItem>
                                      </>
                                    )}
                                    {canManage && (
                                      <>
                                        {canViewResults && <DropdownMenuSeparator />}
                                        {round.status !== "open" ? (
                                          <DropdownMenuItem
                                            onClick={() => changeStatus(round, "open")}
                                            className="gap-2 text-xs"
                                          >
                                            <Download className="hidden" />
                                            {round.status === "closed"
                                              ? tWork("reopenRoundBtn")
                                              : tWork("openRoundBtn")}
                                          </DropdownMenuItem>
                                        ) : (
                                          <DropdownMenuItem
                                            onClick={() => setClosing(round)}
                                            className="dark:text-red-300 dark:focus:text-red-300 gap-2 text-xs text-red-600 focus:text-red-600"
                                          >
                                            {tWork("closeRoundBtn")}
                                          </DropdownMenuItem>
                                        )}
                                      </>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-muted-foreground">
                <span className="tabular-nums">
                  {tWork("pageOf", { page: safePage, totalPages })} ({filteredRounds.length})
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="h-8 px-3 text-xs"
                  >
                    {tWork("previousBtn")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-8 px-3 text-xs"
                  >
                    {tWork("nextBtn")}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <NewRoundDialog
        survey={newRoundOpen ? survey : null}
        onClose={() => setNewRoundOpen(false)}
      />

      <Dialog open={Boolean(closing)} onOpenChange={(o) => !o && setClosing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{tConfirm("closeRoundTitle", { name: closing?.name ?? "" })}</DialogTitle>
            <DialogDescription>{tConfirm("closeRoundDesc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setClosing(null)}>
              {tConfirm("cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => closing && changeStatus(closing, "closed")}
              disabled={changingStatus}
              className="bg-primary text-primary-foreground"
            >
              {tConfirm("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
