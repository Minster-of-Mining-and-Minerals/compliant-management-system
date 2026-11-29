"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Copy, ExternalLink, LockKeyhole, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { ReactNode, RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";
import { useGetAdminAuditEventQuery, type AuditEvent } from "@/redux/api/adminAuditApi";
import { AuditChangeComparison, AuditEventIcon, AuditSeverity, AuditStatus, AuditTime, useAuditLabels } from "./AuditEventPresentation";

function DetailsSection({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return <section className="space-y-2">
    <h3 className="font-semibold">{title}</h3>
    <dl className="grid grid-cols-1 gap-3 rounded-lg border bg-background/50 p-3 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words">{value}</dd>
      </div>)}
    </dl>
  </section>;
}

export function AuditEventDrawer({
  events, selected, select, trigger,
}: {
  events: AuditEvent[];
  selected: AuditEvent | null;
  select: (event: AuditEvent | null) => void;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations("AdminAudit");
  const { actionLabel, targetLabel } = useAuditLabels();
  const { currentData, isFetching, isError, refetch } = useGetAdminAuditEventQuery(selected?.event_id ?? "", { skip: !selected });
  const event = currentData ?? selected;
  const index = events.findIndex((row) => row.event_id === selected?.event_id);

  async function copyId() {
    if (!event) return;
    try {
      await navigator.clipboard.writeText(event.event_id);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  return (
    <Sheet open={!!selected} onOpenChange={(open) => { if (!open) select(null); }}>
      <SheetContent className="w-full gap-0 sm:max-w-[42rem]" showCloseButton={false}
        onCloseAutoFocus={(e) => { if (trigger.current?.isConnected) { e.preventDefault(); trigger.current.focus(); } }}>
        {event && <>
          <SheetHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SheetTitle className="text-lg">{t("eventDetails")}</SheetTitle>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" disabled={index <= 0} aria-label={t("previousEvent")} onClick={() => select(events[index - 1])}>
                  <ChevronLeft aria-hidden />
                </Button>
                <Button variant="ghost" size="icon" disabled={index < 0 || index >= events.length - 1} aria-label={t("nextEvent")} onClick={() => select(events[index + 1])}>
                  <ChevronRight aria-hidden />
                </Button>
                <SheetClose asChild>
                  <Button variant="ghost" size="icon" aria-label={t("close")}><X aria-hidden /></Button>
                </SheetClose>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <SheetDescription className="break-all font-mono text-xs">{event.event_id}</SheetDescription>
              <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={copyId} aria-label={t("copyId")}><Copy aria-hidden /></Button>
            </div>
          </SheetHeader>
          <div className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-6">
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <AuditEventIcon event={event} />
                <div className="min-w-0">
                  <h3 className="font-semibold">{actionLabel(event.action)}</h3>
                  <p className="break-all font-mono text-xs text-muted-foreground">{event.action}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3"><AuditStatus status={event.status} /><AuditSeverity severity={event.severity} /></div>
            </section>
            {isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
              {t("detailError")} <Button size="sm" variant="outline" onClick={() => refetch()}>{t("retry")}</Button>
            </div>}
            <DetailsSection title={t("actor")} rows={[
              [t("name"), event.actor_name],
              [t("actorRoles"), event.actor_roles?.join(", ") || t("notRecorded")],
              [t("department"), event.actor_department_name || t("notRecorded")],
              [t("actorId"), <code key="actor-id" className="break-all text-xs">{event.actor_id}</code>],
            ]} />
            <DetailsSection title={t("target")} rows={[
              [t("name"), targetLabel(event)],
              [t("targetTypeLabel"), t(`targetType.${event.target_type}`)],
              ...(event.target_type === "audit_log" ? [] : [[t("targetId"), <code key="target-id" className="break-all text-xs">{event.target_id}</code>]] as [string, ReactNode][]),
              ...(currentData?.resource_url ? [[t("resourceLink"), <Link key="resource-link" href={currentData.resource_url} className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
                {t("openResource")} <ExternalLink className="size-3" aria-hidden />
              </Link>]] as [string, ReactNode][] : []),
            ]} />
            <DetailsSection title={t("metadata")} rows={[
              [t("time"), <AuditTime key="time" value={event.created_at} full />],
              [t("module"), t(`modules.${event.module}`)],
              [t("source"), t(`sources.${event.source ?? "unknown"}`)],
              ...(event.details.failure ? [[t("failureReason"), t(`failures.${event.details.failure}`)]] as [string, ReactNode][] : []),
              ...(event.details.export_scope && event.details.export_count !== undefined
                ? [[t("exportScope"), t(`scopes.${event.details.export_scope}`)], [t("exportCount"), event.details.export_count]] as [string, ReactNode][] : []),
            ]} />
            <AuditChangeComparison event={event} />
            <details className="group rounded-lg border p-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium">
                {t("technical")} <ChevronDown className="size-4 text-muted-foreground group-open:rotate-180" aria-hidden />
              </summary>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="grid gap-1"><dt className="text-xs text-muted-foreground">{t("requestId")}</dt>
                  <dd className="break-all font-mono text-xs">{event.request_id || t("notRecorded")}</dd>
                </div>
              </dl>
            </details>
            <p className="flex items-start gap-2 text-xs text-muted-foreground" aria-busy={isFetching}>
              <LockKeyhole className="size-4 shrink-0" aria-hidden /> {t("readOnly")}
            </p>
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}
