"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ClipboardList, Eye } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { auditPageSizes, type AuditEvent, type AuditListResult } from "@/redux/api/adminAuditApi";
import { AuditEventIcon, AuditSeverity, AuditStatus, AuditTime, useAuditLabels } from "./AuditEventPresentation";

export function AuditDataTable({
  result, loading, error, retry, page, size, sort, goTo, setSize, changeSort, onEvent,
}: {
  result?: AuditListResult;
  loading: boolean;
  error: boolean;
  retry: () => void;
  page: number;
  size: number;
  sort: "newest" | "oldest";
  goTo: (page: number) => void;
  setSize: (size: number) => void;
  changeSort: () => void;
  onEvent: (event: AuditEvent, button: HTMLButtonElement) => void;
}) {
  const t = useTranslations("AdminAudit");
  const format = useFormatter();
  const { actionLabel, targetLabel } = useAuditLabels();
  const rows = result?.data ?? [];
  const newest = sort === "newest";
  const total = result?.metrics.total ?? 0;
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="text-base font-semibold">{t("eventList")}</h2>
        {result && <span className="text-sm text-muted-foreground" aria-live="polite">{t("eventsCount", { count: total })}</span>}
      </div>
      {error ? <div className="space-y-3 px-4 py-9 text-center" role="alert">
        <p className="text-sm">{t("error")}</p>
        <Button variant="outline" onClick={retry}>{t("retry")}</Button>
      </div> : (
        <div className="[&_[data-slot=table-container]]:max-h-[32rem]">
          <Table aria-label={t("eventList")} aria-busy={loading} className="min-w-[59rem]">
            <TableHeader className="sticky top-0 z-10 bg-muted">
              <TableRow>
                <TableHead scope="col" className="pl-4">{t("event")}</TableHead>
                <TableHead scope="col">{t("actor")}</TableHead>
                <TableHead scope="col">{t("target")}</TableHead>
                <TableHead scope="col" aria-sort={newest ? "descending" : "ascending"}>
                  <Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={changeSort}>
                    {t("time")} {newest ? <ArrowDown aria-hidden /> : <ArrowUp aria-hidden />}
                  </Button>
                </TableHead>
                <TableHead scope="col">{t("severity")}</TableHead>
                <TableHead scope="col">{t("status")}</TableHead>
                <TableHead scope="col" className="pr-4 text-right">{t("eventDetails")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((event) => (
                <TableRow key={event.event_id} className="h-14">
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <AuditEventIcon event={event} />
                      <div>
                        <div className="font-medium">{actionLabel(event.action)}</div>
                        <div className="text-xs text-muted-foreground">{t(`modules.${event.module}`)}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="max-w-40 truncate" title={event.actor_name}>{event.actor_name}</div>
                    {event.actor_roles?.length ? <div className="max-w-40 truncate text-xs text-muted-foreground" title={event.actor_roles.join(", ")}>{event.actor_roles.join(", ")}</div> : null}
                  </TableCell>
                  <TableCell>
                    <div className="max-w-40 truncate" title={targetLabel(event)}>{targetLabel(event)}</div>
                    <div className="text-xs text-muted-foreground">{t(`targetType.${event.target_type}`)}</div>
                  </TableCell>
                  <TableCell><AuditTime value={event.created_at} /></TableCell>
                  <TableCell><AuditSeverity severity={event.severity} /></TableCell>
                  <TableCell><AuditStatus status={event.status} /></TableCell>
                  <TableCell className="pr-4 text-right">
                    <Button type="button" variant="ghost" size="icon" onClick={(e) => onEvent(event, e.currentTarget)}
                      aria-label={t("viewEvent", { event: actionLabel(event.action) })}>
                      <Eye aria-hidden />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!result && loading && Array.from({ length: 4 }, (_, i) => <TableRow key={i} className="h-14" aria-hidden>
                {Array.from({ length: 7 }, (_, j) => <TableCell key={j}><Skeleton className="h-3 w-3/4" /></TableCell>)}
              </TableRow>)}
              {result && !rows.length && <TableRow>
                <TableCell colSpan={7} className="p-0">
                  <span className="sticky left-0 flex w-[min(100vw-2rem,28rem)] flex-col items-start gap-1 whitespace-normal px-4 py-8 text-muted-foreground">
                    <ClipboardList className="mb-1 size-5" aria-hidden />
                    <span className="font-medium text-foreground">{t("empty")}</span>
                    <span>{t("emptyHint")}</span>
                  </span>
                </TableCell>
              </TableRow>}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm">
        <label className="flex items-center gap-2 text-muted-foreground">
          {t("pageSize")}
          <select className="h-8 rounded-md border border-input bg-background px-2 text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {auditPageSizes.map((value) => <option value={value} key={value}>{format.number(value)}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" className="size-8" disabled={page <= 1 || loading}
            aria-label={t("previous")} onClick={() => goTo(page - 1)}><ChevronLeft aria-hidden /></Button>
          <span className="text-muted-foreground">{t("pageNumber", { page, total: Math.max(result?.totalPages ?? 1, page) })}</span>
          <Button type="button" variant="outline" size="icon" className="size-8" disabled={loading || page >= (result?.totalPages ?? 0)}
            aria-label={t("next")} onClick={() => goTo(page + 1)}><ChevronRight aria-hidden /></Button>
        </div>
      </div>
    </section>
  );
}
