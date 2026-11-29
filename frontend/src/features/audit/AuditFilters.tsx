"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  auditCategories, auditModules, auditSeverities, auditSources, auditStatuses, auditTargetTypes,
  type AuditDefinition, type AuditFilters,
} from "@/redux/api/adminAuditApi";
import styles from "./AuditFilters.module.css";

export const auditIdPattern = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
export const isAuditId = (value: string) => new RegExp(`^${auditIdPattern}$`).test(value);

export const filterLabels: Record<keyof AuditFilters, string> = {
  q: "search", user: "user", from: "from", through: "through", module: "module", actor: "actor",
  action: "action", status: "status", category: "category", severity: "severity",
  department: "departmentId", targetType: "targetTypeLabel", targetId: "targetId",
  source: "source", requestId: "requestId",
};
const groupLabels: Partial<Record<keyof AuditFilters, string>> = {
  module: "modules", status: "outcomes", category: "categories", severity: "severities",
  targetType: "targetType", source: "sources",
};

export function useAuditFilterValue() {
  const t = useTranslations("AdminAudit");
  return (field: keyof AuditFilters, value: string) => {
    const group = groupLabels[field];
    const key = group ? `${group}.${value}` : value;
    return (group || field === "action") && t.has(key) ? t(key) : value;
  };
}

export function AuditFilterToolbar({
  draft, setDraft, applied, search, setSearch, apply, reset, remove, definitions, error,
}: {
  draft: AuditFilters;
  setDraft: (filters: AuditFilters) => void;
  applied: AuditFilters;
  search: string;
  setSearch: (search: string) => void;
  apply: () => boolean;
  reset: () => void;
  remove: (field: keyof AuditFilters) => void;
  definitions: Record<string, AuditDefinition>;
  error: string | null;
}) {
  const t = useTranslations("AdminAudit");
  const [advanced, setAdvanced] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const fieldsId = useId();
  const active = Object.entries(applied).filter((entry): entry is [keyof AuditFilters, string] => Boolean(entry[1]));
  const set = (field: keyof AuditFilters, value: string) => setDraft({ ...draft, [field]: value || undefined });
  const valueLabel = useAuditFilterValue();

  function select(field: keyof AuditFilters, options: readonly string[], empty = "all") {
    return <label className="grid min-w-0 grid-cols-1 gap-1.5 text-sm font-medium">
      {t(filterLabels[field])}
      <select value={draft[field] ?? ""} onChange={(e) => set(field, e.target.value)}
        className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm font-normal focus-visible:outline-2 focus-visible:outline-ring">
        <option value="">{t(empty)}</option>
        {options.map((value) => <option key={value} value={value}>{valueLabel(field, value)}</option>)}
      </select>
    </label>;
  }

  function text(field: keyof AuditFilters, placeholder: string, pattern?: string) {
    return <label className="grid min-w-0 grid-cols-1 gap-1.5 text-sm font-medium">
      {t(filterLabels[field])}
      <Input value={draft[field] ?? ""} onChange={(e) => set(field, e.target.value)} placeholder={t(placeholder)}
        maxLength={pattern ? 36 : 100} pattern={pattern} autoComplete="off" className="h-10 bg-background font-normal" />
    </label>;
  }

  return (
    <section className={`${styles.toolbar} space-y-3 rounded-xl border bg-card p-4`} aria-label={t("filters")}>
      <form onSubmit={(e) => { e.preventDefault(); if (apply()) setExpanded(false); }} className="space-y-3">
        <div id={fieldsId} data-expanded={expanded} className={`${styles.fields} grid gap-3`}>
          <label className={`${styles.search} grid min-w-0 grid-cols-1 gap-1.5 text-sm font-medium`}>
            {t("search")}
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-3 z-10 size-4 text-muted-foreground" />
              <Input type="search" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder={t("searchPlaceholder")} autoComplete="off" className="h-10 bg-background pl-9 font-normal" />
            </div>
          </label>
          <label className="grid min-w-0 grid-cols-1 gap-1.5 text-sm font-medium">{t("from")}
            <Input type="date" value={draft.from ?? ""} max={draft.through}
              onChange={(e) => set("from", e.target.value)} className="h-10 bg-background font-normal" />
          </label>
          <label className="grid min-w-0 grid-cols-1 gap-1.5 text-sm font-medium">{t("through")}
            <Input type="date" value={draft.through ?? ""} min={draft.from}
              onChange={(e) => set("through", e.target.value)} className="h-10 bg-background font-normal" />
          </label>
          {select("module", auditModules)}
          {text("actor", "actorPlaceholder")}
          {select("action", Object.keys(definitions))}
          {select("status", auditStatuses)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="sm:hidden" aria-controls={fieldsId}
            aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {t("filters")}
          </Button>
          <Button type="submit" className={expanded ? "" : "hidden sm:inline-flex"}>{t("apply")}</Button>
          <Button type="button" variant="ghost" className={expanded || active.length ? "" : "hidden sm:inline-flex"} onClick={reset}>{t("reset")}</Button>
          <Sheet open={advanced} onOpenChange={setAdvanced}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" className="sm:ml-auto">
                <SlidersHorizontal aria-hidden /> {t("advanced")}
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full gap-0 sm:max-w-md" closeLabel={t("close")}>
              <SheetHeader className="border-b pr-10">
                <SheetTitle>{t("advanced")}</SheetTitle>
                <SheetDescription>{t("advancedDescription")}</SheetDescription>
              </SheetHeader>
              <form onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (apply()) setAdvanced(false);
              }} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
                  {select("category", auditCategories)}
                  {select("severity", auditSeverities)}
                  {text("department", "idPlaceholder", auditIdPattern)}
                  {select("targetType", auditTargetTypes)}
                  {text("targetId", "idPlaceholder", auditIdPattern)}
                  {select("source", auditSources)}
                  {text("requestId", "idPlaceholder", auditIdPattern)}
                  {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
                </div>
                <SheetFooter className="flex-row justify-end border-t">
                  <Button type="button" variant="ghost" onClick={() => { reset(); setAdvanced(false); }}>{t("reset")}</Button>
                  <Button type="submit">{t("apply")}</Button>
                </SheetFooter>
              </form>
            </SheetContent>
          </Sheet>
        </div>
      </form>
      {error && !advanced && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {active.length > 0 && <div className="flex flex-wrap items-center gap-1.5 border-t pt-3 text-xs">
        <span className="mr-1 font-medium text-muted-foreground">{t("activeFilters", { count: active.length })}</span>
        {active.map(([field, value]) => (
          <button key={field} type="button" onClick={() => remove(field)}
            aria-label={t("removeFilter", { filter: t(filterLabels[field]) })}
            className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-muted px-2 py-1 focus-visible:outline-2 focus-visible:outline-ring">
            <span className="truncate">{t(filterLabels[field])} · {valueLabel(field, value)}</span><X className="size-3 shrink-0" aria-hidden />
          </button>
        ))}
      </div>}
    </section>
  );
}
