"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Eye, Inbox, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useGetSurveyDefinitionQuery,
  useListRoundSubmissionsQuery,
} from "@/redux/api/surveyApi";
import type { SurveyListItem, SurveyQuestion } from "@/redux/types/survey";
import { useDepartmentOptions } from "../../useDepartmentOptions";
import ExportDropdown from "../dashboard/ExportDropdown";
import SubmissionDetailsDrawer, {
  formatSubmissionValue,
  type SubmissionRecord,
} from "./SubmissionDetailsDrawer";
import { EmptyState, ErrorState, SectionCard, TabHeader, TabLoadingSkeleton } from "./shared";

const ALL_DEPTS = "__all__";

export default function FormResponsesTab({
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
  const [page, setPage] = useState(1);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const { options: departmentOptions } = useDepartmentOptions();

  const { data: defData } = useGetSurveyDefinitionQuery(survey.survey_id);
  const { data, isLoading, isFetching, isError, refetch } = useListRoundSubmissionsQuery(
    { roundId, page, limit: 15, department: department || undefined },
    { skip: !roundId || !canViewResults },
  );

  // Derive up to 3 preview columns dynamically from the published form definition
  const previewColumns = useMemo<SurveyQuestion[]>(() => {
    const all = (defData?.definition?.sections ?? []).flatMap((s) => s.questions);
    return all
      .filter(
        (q) =>
          !q.sensitive &&
          !["heading", "paragraph", "divider", "info_banner", "department_picker"].includes(q.type),
      )
      .slice(0, 3);
  }, [defData]);

  if (!canViewResults) {
    return (
      <SectionCard className="p-8 text-center text-sm text-slate-600 dark:text-muted-foreground">
        {tWork("noResultsPermission")}
      </SectionCard>
    );
  }

  if (!survey.rounds.length) {
    return (
      <EmptyState
        icon={Inbox}
        title={tWork("noRoundsYet")}
        description={tWork("createRoundToCollect")}
      />
    );
  }

  const rows: SubmissionRecord[] = data?.data ?? [];
  const selectedSubmission = selectedIdx !== null ? rows[selectedIdx] ?? null : null;
  const total = data?.meta.total ?? 0;
  const limit = 15;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="flex flex-col gap-5">
      <TabHeader
        title={tWork("submissionsHeading")}
        description={
          data ? tWork("totalSubmissionsCount", { count: total.toLocaleString() }) : undefined
        }
        actions={
          roundId ? (
            <ExportDropdown roundId={roundId} department={department || undefined} />
          ) : undefined
        }
      />

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-border dark:bg-card">
        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            value={roundId}
            onValueChange={(v) => {
              setRoundId(v);
              setPage(1);
              setSelectedIdx(null);
            }}
          >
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
            onValueChange={(v) => {
              setDepartment(v === ALL_DEPTS ? "" : v);
              setPage(1);
              setSelectedIdx(null);
            }}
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
              onClick={() => {
                setDepartment("");
                setPage(1);
                setSelectedIdx(null);
              }}
              className="dark:text-muted-foreground dark:hover:text-foreground h-9 px-2.5 text-xs text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              {tWork("resetFilters")}
            </Button>
          )}
        </div>
      </div>

      {isLoading && <TabLoadingSkeleton rows={2} />}
      {isError && (
        <ErrorState
          message={tWork("loadResponsesError")}
          retryLabel={tWork("tryAgain")}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && data && rows.length === 0 && (
        <EmptyState
          icon={Inbox}
          title={data.suppressed ? tWork("individualResponsesHidden") : department ? tWork("noMatchingSubmissions") : tWork("noSubmissionsYet")}
          description={data.suppressed
            ? tWork("individualResponsesHiddenDesc", { min: data.min_group_size ?? 5 })
            : department ? tWork("noMatchingFiltersDesc") : tWork("noSubmissionsDesc")}
          action={
            department ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDepartment("");
                  setPage(1);
                }}
                className="h-8 text-xs"
              >
                {tWork("resetFilters")}
              </Button>
            ) : undefined
          }
        />
      )}

      {!isLoading && !isError && data && rows.length > 0 && (
        <>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-xs font-medium text-slate-600 dark:border-border dark:bg-muted/50 dark:text-muted-foreground">
                    <th className="w-28 px-4 py-3">
                      {survey.audience === "internal" ? tWork("colMonth") : tWork("colDate")}
                    </th>
                    <th className="w-24 px-4 py-3">{tWork("colChannel")}</th>
                    {previewColumns.map((col) => (
                      <th key={col.key} className="px-4 py-3">
                        {locale === "am" ? col.label.am || col.label.en : col.label.en}
                      </th>
                    ))}
                    <th className="w-24 px-4 py-3 text-right">{tWork("colDetails")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-border">
                  {rows.map((row, idx) => (
                    <tr
                      key={row.response_id}
                      onClick={() => setSelectedIdx(idx)}
                      className="h-14 cursor-pointer transition-colors hover:bg-slate-50/70 dark:hover:bg-muted/40"
                    >
                      <td className="px-4 py-2.5 text-xs font-medium tabular-nums text-slate-900 dark:text-white">
                        {row.period}
                      </td>
                      <td className="px-4 py-2.5 text-xs uppercase text-slate-600 dark:text-muted-foreground">
                        {row.channel}
                      </td>
                      {previewColumns.map((col) => {
                        const formatted = formatSubmissionValue(row.answers, col);
                        const isNumeric = col.type === "number" || col.type === "decimal" || col.type === "rating";
                        return (
                          <td
                            key={col.key}
                            title={formatted}
                            className={`max-w-[200px] truncate px-4 py-2.5 text-xs text-slate-700 dark:text-muted-foreground ${
                              isNumeric ? "tabular-nums" : ""
                            }`}
                          >
                            {formatted}
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setSelectedIdx(idx)}
                          className="h-8 gap-1.5 px-2.5 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden />
                          {tWork("viewBtn")}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-muted-foreground">
            <span className="tabular-nums">
              {tWork("showingRange", { from, to, total })}
              {data.meta.totalPages > 1 && ` · ${tWork("pageOf", { page: data.meta.page, totalPages: data.meta.totalPages })}`}
            </span>
            {data.meta.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1 || isFetching}
                  onClick={() => setPage((p) => p - 1)}
                  className="h-8 px-3 text-xs"
                >
                  {tWork("previousBtn")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= data.meta.totalPages || isFetching}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 px-3 text-xs"
                >
                  {tWork("nextBtn")}
                </Button>
              </div>
            )}
          </div>
        </>
      )}

      <SubmissionDetailsDrawer
        submission={selectedSubmission}
        definition={defData?.definition}
        locale={locale}
        isInternal={survey.audience === "internal"}
        currentIndex={selectedIdx}
        totalOnPage={rows.length}
        hasPrev={selectedIdx !== null && selectedIdx > 0}
        hasNext={selectedIdx !== null && selectedIdx < rows.length - 1}
        onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() => setSelectedIdx((i) => (i !== null && i < rows.length - 1 ? i + 1 : i))}
        onClose={() => setSelectedIdx(null)}
      />
    </div>
  );
}
