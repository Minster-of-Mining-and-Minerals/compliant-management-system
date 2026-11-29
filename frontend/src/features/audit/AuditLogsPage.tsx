"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { CalendarClock, ChevronRight, ClipboardList, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import {
  auditCategories, auditModules, auditPageSizes, auditSeverities, auditSources, auditStatuses, auditTargetTypes, useGetAdminAuditQuery,
  type AuditEvent, type AuditFilters, type AuditListResult,
} from "@/redux/api/adminAuditApi";
import { SYSTEM_TIMEZONE } from "@/utils/date";
import { AuditFilterToolbar, isAuditId } from "./AuditFilters";
import { AuditDataTable } from "./AuditDataTable";
import { AuditEventDrawer } from "./AuditEventDrawer";
import { AuditExportDialog } from "./AuditExportDialog";

const metrics = [
  { key: "total", Icon: ClipboardList },
  { key: "today", Icon: CalendarClock },
  { key: "security", Icon: ShieldCheck },
  { key: "failed", Icon: TriangleAlert },
] as const;

const urlChoices = { category: auditCategories, module: auditModules, status: auditStatuses,
  severity: auditSeverities, targetType: auditTargetTypes, source: auditSources };
const urlDates = ["from", "through"] as const;
const urlIds = ["user", "targetId", "department"] as const;
const allowedUrlKeys = ["action", ...Object.keys(urlChoices), ...urlDates, ...urlIds] as (keyof AuditFilters)[];

function readUrl(params: Pick<URLSearchParams, "get">): AuditFilters {
  const filters: AuditFilters = {};
  for (const [field, options] of Object.entries(urlChoices)) {
    const value = params.get(field);
    if (value && (options as readonly string[]).includes(value)) filters[field as keyof AuditFilters] = value;
  }
  for (const field of urlDates) {
    const value = params.get(field);
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) filters[field] = value;
  }
  for (const field of urlIds) {
    const value = params.get(field);
    if (value && isAuditId(value)) filters[field] = value;
  }
  if (!filters.targetType) delete filters.targetId;
  const action = params.get("action");
  if (action && /^[a-z_]{1,48}$/.test(action)) filters.action = action;
  return filters;
}

function AuditMetricCards({ result, loading }: { result?: AuditListResult; loading: boolean }) {
  const t = useTranslations("AdminAudit");
  const format = useFormatter();
  return (
    <section aria-label={t("summary")} className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {metrics.map(({ key, Icon }) => (
        <div key={key} className="flex min-w-0 flex-col rounded-xl border bg-card p-3.5 sm:p-4">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <h2 className="min-w-0 text-sm font-medium leading-tight">{t(`metrics.${key}`)}</h2>
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </div>
          {loading && !result ? <Skeleton className="mt-2 h-8 w-12" /> : <p className="mt-1.5 text-[1.75rem] font-semibold leading-tight tabular-nums">
            {result ? format.number(result.metrics[key]) : "—"}
          </p>}
          <p className="mt-1 text-xs text-muted-foreground">{t(`metricScope.${key}`)}</p>
        </div>
      ))}
    </section>
  );
}

export function AuditLogsPage() {
  const t = useTranslations("AdminAudit");
  const params = useSearchParams();
  const { can } = usePermissions();
  const [draft, setDraft] = useState(() => readUrl(params));
  const [applied, setApplied] = useState(() => readUrl(params));
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(() => /^[1-9]\d{0,5}$/.test(params.get("page") ?? "") ? Number(params.get("page")) : 1);
  const [size, setSize] = useState(() => auditPageSizes.includes(Number(params.get("pageSize"))) ? Number(params.get("pageSize")) : 25);
  const [sort, setSort] = useState<"newest" | "oldest">(() => params.get("sort") === "oldest" ? "oldest" : "newest");
  const [selected, setSelected] = useState<AuditEvent | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const lastTrigger = useRef<HTMLButtonElement>(null);
  const filters = { ...applied, q: debounced || undefined };
  const query = { ...filters, page: String(page), pageSize: String(size), sort };
  const { currentData, data, isFetching, isError, refetch } = useGetAdminAuditQuery(query, { refetchOnMountOrArgChange: true });
  const category = applied.category || "all";

  useEffect(() => {
    const next = search.trim();
    if (next === debounced) return;
    const timer = window.setTimeout(() => { setDebounced(next); setPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [debounced, search]);

  useEffect(() => {
    const current = new URL(window.location.href);
    const next = new URLSearchParams();
    for (const field of allowedUrlKeys) {
      if (applied[field] && (field !== "user" || isAuditId(applied[field]))) next.set(field, applied[field]);
    }
    if (page !== 1) next.set("page", String(page));
    if (size !== 25) next.set("pageSize", String(size));
    if (sort !== "newest") next.set("sort", sort);
    const suffix = next.size ? `?${next.toString()}` : "";
    if (current.search !== suffix) window.history.replaceState(null, "", current.pathname + suffix);
  }, [applied, page, size, sort]);

  function apply() {
    if ((draft.from && draft.through && draft.from > draft.through) ||
        (draft.targetId && !draft.targetType) ||
        [draft.targetId, draft.department, draft.requestId].some((value) => value && !isAuditId(value))) {
      setFilterError(t("invalidFilters"));
      return false;
    }
    setFilterError(null);
    setApplied(draft);
    setDebounced(search.trim());
    setPage(1);
    return true;
  }

  function remove(field: keyof AuditFilters) {
    if (field === "q") { setSearch(""); setDebounced(""); }
    else {
      const removeField = (filters: AuditFilters) => ({
        ...filters, [field]: undefined, ...(field === "targetType" && { targetId: undefined }),
      });
      setApplied(removeField);
      setDraft(removeField);
    }
    setFilterError(null);
    setPage(1);
  }

  function reset() {
    setDraft({});
    setApplied({});
    setSearch("");
    setDebounced("");
    setFilterError(null);
    setPage(1);
  }

  return (
    <div className="min-w-0 space-y-5">
      <nav aria-label={t("breadcrumb")} className="flex items-center gap-2 text-sm text-muted-foreground">
        {t("administration")} <ChevronRight className="size-3.5" aria-hidden />
        <span aria-current="page" className="font-medium text-foreground">{t("title")}</span>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{t("title")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("intro")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={isFetching} onClick={() => refetch()} aria-busy={isFetching}>
            <RefreshCw aria-hidden className={cn(isFetching && "animate-spin")} /> {t(isFetching ? "refreshing" : "refresh")}
          </Button>
          {can("AUDIT_LOG:EXPORT") && <AuditExportDialog query={query} filters={filters} result={isError ? undefined : currentData} onExport={() => { void refetch(); }} />}
        </div>
      </header>
      <AuditMetricCards result={isError ? undefined : currentData} loading={isFetching} />
      <p className="text-xs text-muted-foreground">{t("timezoneScope", { zone: SYSTEM_TIMEZONE })}</p>
      <Tabs value={category} onValueChange={(value) => {
        const next = value === "all" ? undefined : value;
        setDraft((previous) => ({ ...previous, category: next }));
        setApplied((previous) => ({ ...previous, category: next }));
        setPage(1);
      }} className="min-w-0 gap-4">
        <div className="overflow-x-auto border-b [scrollbar-width:thin]">
          <TabsList className="h-10 min-w-max gap-1 rounded-none border-0 bg-transparent p-0">
            {(["all", ...auditCategories] as const).map((value) => <TabsTrigger key={value} value={value}
              className="h-10 rounded-none border-0 border-b-2 border-transparent bg-transparent px-3.5 shadow-none data-[state=active]:border-b-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:border-b-primary dark:data-[state=active]:bg-transparent">
              {t(`categories.${value}`)}
            </TabsTrigger>)}
          </TabsList>
        </div>
        <TabsContent value={category} className="min-w-0 space-y-4">
          <AuditFilterToolbar draft={draft} setDraft={setDraft} applied={filters} search={search} setSearch={setSearch}
            apply={apply} reset={reset} remove={remove} definitions={data?.definitions ?? {}} error={filterError} />
          <AuditDataTable result={currentData} loading={isFetching} error={isError} retry={() => { void refetch(); }}
            page={page} size={size} sort={sort} goTo={setPage} setSize={(value) => { setSize(value); setPage(1); }}
            changeSort={() => { setSort(sort === "newest" ? "oldest" : "newest"); setPage(1); }}
            onEvent={(event, button) => { lastTrigger.current = button; setSelected(event); }} />
        </TabsContent>
      </Tabs>
      <AuditEventDrawer events={currentData?.data ?? []} selected={selected} select={setSelected} trigger={lastTrigger} />
    </div>
  );
}
