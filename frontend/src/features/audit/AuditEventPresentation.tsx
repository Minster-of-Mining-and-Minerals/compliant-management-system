"use client";

import { useLocale, useTranslations } from "next-intl";
import { Database, Download, KeyRound, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { SYSTEM_TIMEZONE } from "@/utils/date";
import type { AuditEvent, AuditValue } from "@/redux/api/adminAuditApi";

const icons = { security: ShieldCheck, administrative: Users, data: Database, exports: Download };

export function AuditEventIcon({ event }: { event: AuditEvent }) {
  const Icon = event.action === "password_reset" || event.action === "password_changed" ? KeyRound : icons[event.category] ?? ShieldCheck;
  return <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
    <Icon className="size-4" aria-hidden />
  </span>;
}

export function AuditStatus({ status }: { status: AuditEvent["status"] }) {
  const t = useTranslations("AdminAudit");
  return <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2 py-0.5 text-xs font-medium">
    <span aria-hidden className={cn("size-1.5 rounded-full", {
      "bg-chart-2 dark:bg-chart-5": status === "success",
      "bg-golden-dark dark:bg-golden-bright": status === "denied",
      "bg-destructive": status === "failed",
    })} />
    {t(`outcomes.${status}`)}
  </span>;
}

export function AuditSeverity({ severity }: { severity: AuditEvent["severity"] }) {
  const t = useTranslations("AdminAudit");
  return <span className="inline-flex items-center gap-2 text-xs font-medium">
    <span aria-hidden className={cn("size-1.5 rounded-full bg-muted-foreground", {
      "bg-golden-dark dark:bg-golden-bright": severity === "warning",
      "bg-destructive": severity === "critical",
    })} />
    {t(`severities.${severity}`)}
  </span>;
}

export function AuditTime({ value, full = false }: { value: string; full?: boolean }) {
  const locale = useLocale();
  const date = new Date(value);
  const text = new Intl.DateTimeFormat(locale, {
    dateStyle: full ? "full" : "medium", timeStyle: full ? "long" : "short", timeZone: SYSTEM_TIMEZONE,
  }).format(date);
  return <time dateTime={value} className="tabular-nums">{text}{full && ` (${SYSTEM_TIMEZONE})`}</time>;
}

export function useAuditLabels() {
  const t = useTranslations("AdminAudit");
  return {
    actionLabel: (action: string) => t.has(action) ? t(action) : action,
    targetLabel: (event: AuditEvent) => event.target_name || (event.target_type === "audit_log" ? t("title") : t("unknown")),
  };
}

export function AuditChangeComparison({ event }: { event: AuditEvent }) {
  const t = useTranslations("AdminAudit");
  const details = event.details;
  const changes = [...(details.changes ?? [])];
  if (details.previous_name) changes.push({ field: "name", before: details.previous_name, after: event.target_name });
  const hasDelta = Boolean(details.added?.length || details.removed?.length);
  const valueLabel = (field: string, value: AuditValue) => {
    if (value === null) return t("notSet");
    if (typeof value === "boolean") return t(value ? "yes" : "no");
    if (["status", "audience"].includes(field) && t.has(`fieldValues.${value}`)) return t(`fieldValues.${value}`);
    return String(value);
  };
  if (!changes.length && !hasDelta && !details.description_changed) return null;
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">{t("changes")}</h3>
      {!!changes.length && (
        <div className="overflow-hidden rounded-lg border text-sm">
          <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 border-b bg-muted/60 px-3 py-2 text-xs font-medium">
            <span>{t("field")}</span><span>{t("before")}</span><span>{t("after")}</span>
          </div>
          {changes.map(({ field, before, after }) => (
            <div key={field} className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 border-b px-3 py-2 last:border-0">
              <span className="break-words font-medium">{t.has(`fields.${field}`) ? t(`fields.${field}`) : field}</span>
              <span className="break-all text-muted-foreground">{valueLabel(field, before)}</span>
              <span className="break-all">{valueLabel(field, after)}</span>
            </div>
          ))}
        </div>
      )}
      {hasDelta && (
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="mb-1 font-medium text-destructive">{t("removedLabel")}</p>
            <ul className="space-y-1 break-all">{details.removed?.map((name, i) => <li key={`${name}-${i}`}>{name}</li>)}</ul>
            {!details.removed?.length && <span className="text-muted-foreground">{t("none")}</span>}
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="mb-1"><Badge status="resolved">{t("addedLabel")}</Badge></p>
            <ul className="space-y-1 break-all">{details.added?.map((name, i) => <li key={`${name}-${i}`}>{name}</li>)}</ul>
            {!details.added?.length && <span className="text-muted-foreground">{t("none")}</span>}
          </div>
        </div>
      )}
      {details.description_changed && <p className="text-sm text-muted-foreground">{t("descriptionChanged")}</p>}
    </section>
  );
}
