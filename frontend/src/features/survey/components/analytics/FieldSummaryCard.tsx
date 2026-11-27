"use client";

import type { Bilingual, SurveyResults } from "@/redux/types/survey";
import { cn } from "@/lib/utils";

export type DynamicFieldSummaryItem = NonNullable<SurveyResults["dynamicFieldSummaries"]>[number];

export function localizedBilingual(b: Bilingual | null | undefined, locale: string): string {
  if (!b) return "";
  return locale === "am" ? b.am || b.en : b.en || b.am;
}

const MULTI_TYPES = new Set(["multi_select", "multiple_choice", "ranking"]);

export function FieldSummaryCard({
  item,
  locale,
  totalResponses,
  questionNumber,
}: {
  item: DynamicFieldSummaryItem;
  locale: string;
  totalResponses?: number;
  questionNumber?: number;
}) {
  const label = localizedBilingual(item.label, locale) || item.key;
  const isMulti = MULTI_TYPES.has(item.type);

  return (
    <div
      data-print-keep
      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-border dark:bg-card"
    >
      <div>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div lang={locale} className="font-semibold text-slate-900 dark:text-white">
              {questionNumber !== undefined ? `${questionNumber}. ` : ""}
              {label}
            </div>
            <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-muted dark:text-muted-foreground">
              {item.type}
            </span>
          </div>
          {"n" in item && (
            <span className="shrink-0 font-medium tabular-nums text-slate-500 dark:text-muted-foreground">
              n = {item.n}
            </span>
          )}
        </div>

        {"average" in item ? (
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50/70 p-3 dark:bg-muted/40 sm:grid-cols-4">
            <div>
              <span className="block text-[11px] text-slate-500 dark:text-muted-foreground">Average</span>
              <strong className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                {item.average}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-slate-500 dark:text-muted-foreground">Min</span>
              <strong className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                {item.min}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-slate-500 dark:text-muted-foreground">Max</span>
              <strong className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                {item.max}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-slate-500 dark:text-muted-foreground">Sum</span>
              <strong className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                {item.sum}
              </strong>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {Object.entries(item.counts).length === 0 ? (
              <p className="dark:text-muted-foreground py-2 text-slate-400">No responses recorded for this field.</p>
            ) : (
              Object.entries(item.counts)
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => {
                  const sumSelections = Object.values(item.counts).reduce((s, x) => s + x, 0) || 1;
                  const denom = isMulti && totalResponses && totalResponses > 0 ? totalResponses : sumSelections;
                  const pct = Math.min(100, Math.round((v / denom) * 100));
                  return (
                    <div key={k} className="flex flex-col gap-1">
                      <div className="flex justify-between gap-2">
                        <span className="truncate text-slate-700 dark:text-muted-foreground">{k}</span>
                        <span className="shrink-0 font-medium tabular-nums text-slate-600 dark:text-muted-foreground">
                          {v} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-muted">
                        <div
                          className={cn("h-full rounded-full bg-primary transition-all")}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        )}
      </div>

      {isMulti && !("average" in item) && totalResponses ? (
        <p className="dark:text-muted-foreground mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-border">
          Percentages reflect share of {totalResponses} respondents (multiple selections allowed).
        </p>
      ) : null}
    </div>
  );
}
