"use client";

import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, ClipboardList, FileText } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { MySurveyRound } from "@/redux/types/survey";
import { formatDate } from "@/utils/date";
import FormDeadlineIndicator from "./FormDeadlineIndicator";
import FormPrivacyIndicator from "./FormPrivacyIndicator";
import FormStatusBadge from "./FormStatusBadge";
import { isClosingSoon, isSurveyType } from "./inboxHelpers";

export default function StaffFormCard({ round }: { round: MySurveyRound }) {
  const locale = useLocale();
  const t = useTranslations("MyForms.card");
  const tFilters = useTranslations("MyForms.filters");

  const isSurvey = isSurveyType(round);
  const closingSoon = isClosingSoon(round);
  const title = locale === "am" ? round.survey.title_am || round.survey.title : round.survey.title;
  const description = locale === "am"
    ? round.survey.description_am || round.survey.description
    : round.survey.description;
  const Icon = isSurvey ? ClipboardList : FileText;

  return (
    <article
      className={`flex flex-col justify-between gap-4 rounded-xl border bg-white p-5 transition-colors dark:bg-card ${
        closingSoon
          ? "dark:ring-amber-400/40 border-amber-300 ring-1 ring-amber-200/70 dark:border-amber-800"
          : "dark:hover:border-border border-slate-200 hover:border-slate-300 dark:border-border"
      }`}
    >
      {/* Header */}
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon aria-hidden className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="dark:text-muted-foreground text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {isSurvey ? tFilters("typeSurvey") : tFilters("typeForm")}
              </span>
              <h3 lang={locale} className="text-base font-semibold leading-snug text-slate-900 dark:text-white">
                {title}
              </h3>
            </div>
          </div>
          <FormStatusBadge hasResponded={round.has_responded} closingSoon={closingSoon} />
        </div>

        {description && (
          <p lang={locale} className="line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
            {description}
          </p>
        )}

        {/* Metadata */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-md bg-primary/10 px-2.5 py-0.5 font-medium text-primary">
            {t("roundLabel", { name: round.name })}
          </span>
          {round.opens_at && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-muted dark:text-muted-foreground">
              {t("opens", { date: formatDate(round.opens_at) })}
            </span>
          )}
          <FormDeadlineIndicator closesAt={round.closes_at} closingSoon={closingSoon} />
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 dark:border-border">
        <FormPrivacyIndicator isAnonymous={isSurvey} />
        <Link
          href={`/surveys/${round.round_id}`}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto sm:self-end"
        >
          {isSurvey ? t("startSurvey") : t("startForm")}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
    </article>
  );
}
