"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { SurveyDefinition, SurveyQuestion } from "@/redux/types/survey";

export interface SubmissionRecord {
  response_id: string;
  period: string;
  channel: string;
  department: { name: string; name_am: string | null } | null;
  answers: {
    question_key: string;
    item_key: string | null;
    value_number: number | null;
    value_choice: string | null;
    value_text: string | null;
  }[];
}

export function formatSubmissionValue(
  answers: SubmissionRecord["answers"],
  q: SurveyQuestion,
): string {
  const matches = answers.filter((a) => a.question_key === q.key);
  if (!matches.length) return "—";

  if (q.type === "department_rating" || q.type === "matrix") {
    return matches
      .map((m) => `${m.item_key}: ${m.value_number ?? m.value_choice ?? m.value_text ?? "—"}`)
      .join(" · ");
  }

  const raw = matches[0].value_number ?? matches[0].value_choice ?? matches[0].value_text ?? "";
  if (typeof raw === "string" && raw.startsWith("data:image/")) return "[Signature captured]";
  if (typeof raw === "string" && (raw.startsWith("[") || raw.startsWith("{"))) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item, idx) =>
            typeof item === "object" && item !== null
              ? `#${idx + 1}: ${Object.entries(item).map(([k, v]) => `${k}=${v}`).join(", ")}`
              : String(item),
          )
          .join(" | ");
      }
      if (typeof parsed === "object" && parsed !== null) {
        return Object.entries(parsed).map(([k, v]) => `${k}: ${v}`).join(" · ");
      }
    } catch {
      // fallback
    }
  }
  return String(raw || "—");
}

function isFullWidthField(q: SurveyQuestion): boolean {
  return [
    "text",
    "long_text",
    "department_rating",
    "matrix",
    "repeater",
    "signature",
    "gps",
    "date_range",
    "file",
    "multi_select",
    "ranking",
  ].includes(q.type);
}

function renderRichFieldValue(
  answers: SubmissionRecord["answers"],
  q: SurveyQuestion,
  locale: string,
): ReactNode {
  const matches = answers.filter((a) => a.question_key === q.key);
  if (!matches.length) return <span className="dark:text-muted-foreground text-slate-400">—</span>;

  // Matrices / Department ratings -> readable table
  if (q.type === "department_rating" || q.type === "matrix") {
    return (
      <div className="mt-1 overflow-x-auto rounded-lg border border-slate-200 dark:border-border">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left font-medium text-slate-600 dark:border-border dark:bg-muted/50 dark:text-muted-foreground">
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2 text-right">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-border">
            {matches.map((m, idx) => (
              <tr key={idx}>
                <td className="px-3 py-2 font-medium text-slate-700 dark:text-foreground">
                  {m.item_key || "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-slate-900 dark:text-white">
                  {m.value_number ?? m.value_choice ?? m.value_text ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const raw = matches[0].value_number ?? matches[0].value_choice ?? matches[0].value_text ?? "";

  // Signature data URL -> bordered preview image
  if (typeof raw === "string" && raw.startsWith("data:image/")) {
    return (
      <div className="dark:bg-card mt-1 inline-block rounded-lg border border-slate-200 bg-white p-2 dark:border-input">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={raw} alt="Signature" className="max-h-28 w-auto object-contain" />
      </div>
    );
  }

  // Structured JSON (repeating groups, GPS, date ranges, multi-select)
  if (typeof raw === "string" && (raw.startsWith("[") || raw.startsWith("{"))) {
    try {
      const parsed = JSON.parse(raw);

      if (Array.isArray(parsed)) {
        if (parsed.length === 0) return <span className="dark:text-muted-foreground text-slate-400">—</span>;
        if (typeof parsed[0] === "object" && parsed[0] !== null) {
          return (
            <div className="mt-1 space-y-2">
              {parsed.map((record, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs dark:border-border dark:bg-muted/40"
                >
                  <div className="mb-1.5 font-semibold text-slate-600 dark:text-muted-foreground">
                    #{idx + 1}
                  </div>
                  <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                    {Object.entries(record as Record<string, unknown>).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <dt className="dark:text-muted-foreground text-slate-500">{k}</dt>
                        <dd className="font-medium text-slate-900 dark:text-white">{String(v ?? "—")}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          );
        }
        return (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {parsed.map((item, idx) => (
              <span
                key={idx}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-muted dark:text-foreground"
              >
                {String(item)}
              </span>
            ))}
          </div>
        );
      }

      if (typeof parsed === "object" && parsed !== null) {
        const obj = parsed as Record<string, unknown>;
        if (q.type === "gps" && ("lat" in obj || "latitude" in obj)) {
          const lat = obj.lat ?? obj.latitude;
          const lng = obj.lng ?? obj.longitude;
          return (
            <span className="font-mono text-xs tabular-nums text-slate-800 dark:text-foreground">
              {String(lat)}, {String(lng)}
            </span>
          );
        }
        if (q.type === "date_range" && ("start" in obj || "from" in obj)) {
          const start = obj.start ?? obj.from ?? "—";
          const end = obj.end ?? obj.to ?? "—";
          return (
            <span className="tabular-nums">
              {String(start)} — {String(end)}
            </span>
          );
        }
        return (
          <dl className="mt-1 space-y-1 text-xs">
            {Object.entries(obj).map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="dark:text-muted-foreground text-slate-500">{k}:</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{String(v ?? "—")}</dd>
              </div>
            ))}
          </dl>
        );
      }
    } catch {
      // fall through to plain text
    }
  }

  return (
    <span lang={locale} className="whitespace-pre-wrap break-words">
      {String(raw || "—")}
    </span>
  );
}

export default function SubmissionDetailsDrawer({
  submission,
  definition,
  locale,
  isInternal,
  currentIndex,
  totalOnPage,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
}: {
  submission: SubmissionRecord | null;
  definition?: SurveyDefinition;
  locale: string;
  isInternal: boolean;
  currentIndex?: number | null;
  totalOnPage?: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const tWork = useTranslations("SurveyAdmin.workspace");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const sections = definition?.sections ?? [];

  return (
    <Sheet open={Boolean(submission)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="flex h-full w-full max-w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-slate-200 px-5 py-4 dark:border-border">
          <div className="flex items-center justify-between gap-2 pr-8">
            <div className="min-w-0">
              <SheetTitle className="text-base font-semibold text-slate-900 dark:text-white">
                {tWork("submissionDetailsTitle")}
              </SheetTitle>
              <SheetDescription className="mt-0.5 flex items-center gap-2 font-mono text-xs">
                <span>Ref: {submission?.response_id.slice(0, 8)}</span>
                {currentIndex !== null && currentIndex !== undefined && totalOnPage ? (
                  <span className="dark:text-muted-foreground text-slate-400">
                    ({currentIndex + 1} / {totalOnPage})
                  </span>
                ) : null}
              </SheetDescription>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                disabled={!hasPrev}
                onClick={onPrev}
                className="h-8 w-8 p-0"
                aria-label={tWork("previousSubmission")}
                title={tWork("previousSubmission")}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!hasNext}
                onClick={onNext}
                className="h-8 w-8 p-0"
                aria-label={tWork("nextSubmission")}
                title={tWork("nextSubmission")}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </SheetHeader>

        {submission && (
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {/* Compact Metadata Grid */}
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs dark:border-border dark:bg-muted/50 sm:grid-cols-3">
              <div>
                <dt className="text-slate-500 dark:text-muted-foreground">
                  {isInternal ? tWork("colMonth") : tWork("submittedDateLabel")}
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-white">
                  {submission.period}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-muted-foreground">{tWork("colChannel")}</dt>
                <dd className="mt-0.5 font-semibold uppercase text-slate-900 dark:text-white">
                  {submission.channel}
                </dd>
              </div>
              {submission.department && (
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-slate-500 dark:text-muted-foreground">{tWork("departmentLabel")}</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {locale === "am"
                      ? submission.department.name_am || submission.department.name
                      : submission.department.name}
                  </dd>
                </div>
              )}
            </dl>

            {/* Collapsible Form Sections */}
            {sections.length > 0 ? (
              sections.map((sec) => {
                const isClosed = Boolean(collapsed[sec.key]);
                const secTitle = locale === "am" ? sec.title.am || sec.title.en : sec.title.en;
                const fields = sec.questions.filter(
                  (q) => !["heading", "paragraph", "divider", "info_banner"].includes(q.type),
                );
                if (!fields.length) return null;

                return (
                  <section
                    key={sec.key}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card"
                  >
                    <button
                      type="button"
                      aria-expanded={!isClosed}
                      onClick={() => setCollapsed((p) => ({ ...p, [sec.key]: !isClosed }))}
                      className="flex w-full items-center justify-between bg-slate-50/60 px-4 py-3 text-left text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100/70 dark:bg-muted/40 dark:text-white dark:hover:bg-muted"
                    >
                      <span lang={locale}>{secTitle}</span>
                      {isClosed ? (
                        <ChevronDown className="dark:text-muted-foreground h-4 w-4 text-slate-400" aria-hidden />
                      ) : (
                        <ChevronUp className="dark:text-muted-foreground h-4 w-4 text-slate-400" aria-hidden />
                      )}
                    </button>

                    {!isClosed && (
                      <div className="grid grid-cols-1 gap-4 border-t border-slate-100 p-4 dark:border-border sm:grid-cols-2">
                        {fields.map((q) => {
                          const label = locale === "am" ? q.label.am || q.label.en : q.label.en;
                          const full = isFullWidthField(q);
                          return (
                            <div
                              key={q.key}
                              className={`flex flex-col gap-1 text-sm ${full ? "sm:col-span-2" : ""}`}
                            >
                              <span lang={locale} className="text-xs font-medium text-slate-500 dark:text-muted-foreground">
                                {label}
                              </span>
                              <div className="text-sm text-slate-900 dark:text-foreground">
                                {renderRichFieldValue(submission.answers, q, locale)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-border dark:border-border">
                {submission.answers.map((a, idx) => (
                  <div key={idx} className="flex flex-col gap-1 p-3.5 text-sm">
                    <span className="dark:text-muted-foreground text-xs font-medium text-slate-500">{a.question_key}</span>
                    <span>{a.value_number ?? a.value_choice ?? a.value_text ?? "—"}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
