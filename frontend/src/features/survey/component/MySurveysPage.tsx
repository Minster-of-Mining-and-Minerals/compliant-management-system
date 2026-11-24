"use client";

import { Link } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import { ArrowRight, CheckCircle2, ClipboardList, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGetMySurveysQuery } from "@/redux/api/surveyApi";
import { formatDate } from "@/utils/date";

export default function MySurveysPage() {
  const locale = useLocale();
  const { data: rounds = [], isLoading, isError, refetch } = useGetMySurveysQuery();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-slate-900">Surveys</h1>
        <p className="text-sm text-slate-600">Satisfaction surveys you are invited to answer. Your answers are anonymous.</p>
      </div>

      {isLoading && (
        <div className="flex flex-col gap-3" aria-hidden>
          <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      )}

      {isError && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5">
          <span className="font-semibold text-slate-900">Surveys could not be loaded.</span>
          <Button type="button" variant="outline" onClick={() => refetch()} className="self-start">
            Try again
          </Button>
        </div>
      )}

      {!isLoading && !isError && rounds.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <ClipboardList aria-hidden className="h-10 w-10 text-slate-400" />
          <span className="font-semibold text-slate-900">No surveys are open right now</span>
          <span className="text-sm text-slate-600">When a new satisfaction survey opens, it will appear here.</span>
        </div>
      )}

      {rounds.map((round) => {
        const title = locale === "am" ? round.survey.title_am || round.survey.title : round.survey.title;
        return (
          <article key={round.round_id} className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">Round: {round.name}</span>
                {round.closes_at && (
                  <span className="rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-900">Closes {formatDate(round.closes_at)}</span>
                )}
              </div>
              <span className="flex items-center gap-1.5 text-sm text-slate-600">
                <ShieldCheck aria-hidden className="h-4 w-4 text-green-700" />
                Anonymous · about 5 minutes
              </span>
            </div>
            {round.has_responded ? (
              <span className="inline-flex items-center gap-2 self-start rounded-lg bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-800 sm:self-center">
                <CheckCircle2 aria-hidden className="h-4 w-4" />
                Answered — thank you
              </span>
            ) : (
              <Link
                href={`/surveys/${round.round_id}`}
                className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90 sm:self-center"
              >
                Start survey
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            )}
          </article>
        );
      })}
    </div>
  );
}
