"use client";

import { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ResultGroup, SurveyResults } from "@/redux/types/survey";
import { localizedBilingual } from "./FieldSummaryCard";

export function HiddenGroup({ group }: { group: ResultGroup }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-muted-foreground">
      <Lock aria-hidden className="h-3.5 w-3.5 shrink-0" />
      {group.hiddenReason === "small_group"
        ? "Hidden — fewer than minimum responses"
        : "Hidden — protects another small group"}
    </span>
  );
}

function DeptBarRow({
  label,
  sub,
  group,
}: {
  label: string;
  sub?: string | null;
  group: ResultGroup;
}) {
  return (
    <div className="flex flex-col gap-1.5" data-print-keep>
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="font-medium text-slate-900 dark:text-white">
          {label}
          {sub && (
            <span className="block text-[11px] font-normal text-slate-500 dark:text-muted-foreground">
              {sub}
            </span>
          )}
        </span>
        {!group.hidden && (
          <span className="shrink-0 font-medium tabular-nums text-slate-600 dark:text-muted-foreground">
            {group.index ?? "—"}% · avg {group.average ?? "—"} · n = {group.n}
          </span>
        )}
      </div>
      {group.hidden ? (
        <div className="flex h-6 items-center rounded-md border border-dashed border-slate-300 px-2.5 dark:border-input">
          <HiddenGroup group={group} />
        </div>
      ) : (
        <div
          className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-muted"
          title={`${label}: ${group.index ?? 0}% (${group.n ?? 0} responses)`}
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${group.index ?? 0}%` }}
          />
        </div>
      )}
    </div>
  );
}

type SortKey = "index_desc" | "index_asc" | "n_desc" | "name_asc";

export default function DepartmentComparisonSection({
  data,
  locale,
}: {
  data: SurveyResults;
  locale: string;
}) {
  const [sortBy, setSortBy] = useState<SortKey>("index_desc");
  const isExternal = data.survey.audience === "external";

  const rows = useMemo(() => {
    const base = isExternal
      ? data.byDepartment.map((d) => ({
          id: d.sectorNodeId ?? "none",
          label:
            (locale === "am" ? d.name_am || d.name : d.name) ?? "Not specified (website)",
          sub: locale === "am" ? d.name : d.name_am,
          group: d as ResultGroup,
        }))
      : data.departmentRatings.flatMap((dr) =>
          dr.items.map((item) => ({
            id: `${dr.questionKey}-${item.key}`,
            label: localizedBilingual(item.label, locale),
            sub: locale === "am" ? item.label.en : item.label.am,
            group: item as ResultGroup,
          })),
        );

    return [...base].sort((a, b) => {
      if (sortBy === "index_desc") return (b.group.index ?? -1) - (a.group.index ?? -1);
      if (sortBy === "index_asc") return (a.group.index ?? 999) - (b.group.index ?? 999);
      if (sortBy === "n_desc") return (b.group.n ?? -1) - (a.group.n ?? -1);
      return a.label.localeCompare(b.label);
    });
  }, [data.byDepartment, data.departmentRatings, isExternal, locale, sortBy]);

  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-border dark:bg-card"
      aria-labelledby="dept-title"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="dept-title" className="text-[15px] font-semibold text-slate-900 dark:text-white">
            {isExternal ? "Satisfaction by department visited" : "Departments rated by staff"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
            {isExternal
              ? "From the QR poster or department selected on the public form"
              : "Satisfaction index per department"}
          </p>
        </div>
        {rows.length > 1 && (
          <div data-print-hide>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
              <SelectTrigger className="h-8 w-44 text-xs" aria-label="Sort departments">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="index_desc">Highest index first</SelectItem>
                <SelectItem value="index_asc">Lowest index first</SelectItem>
                <SelectItem value="n_desc">Most responses</SelectItem>
                <SelectItem value="name_asc">Name (A–Z)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-muted-foreground">
          No department breakdown data available for this selection.
        </p>
      ) : (
        <div className="space-y-3.5">
          {rows.map((row) => (
            <DeptBarRow key={row.id} label={row.label} sub={row.sub} group={row.group} />
          ))}
        </div>
      )}
    </section>
  );
}
