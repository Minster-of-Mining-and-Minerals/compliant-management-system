"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { focusFirstInvalid } from "@/components/ui/field";
import { useIsMobile } from "@/hooks/use-mobile";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import { useGetStaffSurveyQuery, useSubmitStaffSurveyMutation } from "@/redux/api/surveyApi";
import type { DepartmentRatingQuestion, RatingQuestion, SurveyAnswers } from "@/redux/types/survey";
import { formatDate } from "@/utils/date";
import { pickText } from "./SurveyQuestionField";
import DynamicFieldRenderer from "../components/DynamicFieldRenderer";
import { DepartmentRatingGrid, RatingGrid } from "./RatingGrid";
import { validateQuestions, type SurveyError } from "../validateSurveyAnswers";

type ContentLanguage = "am" | "en";

export default function StaffSurveyForm({ roundId }: { roundId: string }) {
  const t = useTranslations("Survey");
  const isMobile = useIsMobile();
  const { data, isLoading, error: loadError, refetch } = useGetStaffSurveyQuery(roundId);
  const [submitSurvey, { isLoading: isSubmitting }] = useSubmitStaffSurveyMutation();

  // The questionnaire is written in Amharic; staff can switch the questions to English
  const [lang, setLang] = useState<ContentLanguage>("am");
  const [answers, setAnswers] = useState<SurveyAnswers>({});
  const [errors, setErrors] = useState<Record<string, SurveyError>>({});
  const [submitted, setSubmitted] = useState(false);

  const title = data ? (lang === "am" ? data.survey.title_am || data.survey.title : data.survey.title) : undefined;
  useBreadcrumbTitleEffect(title, roundId);

  const errorText = (key: string) => {
    const e = errors[key];
    return e ? t(`errors.${e.code}`, { max: e.max ?? 0 }) : undefined;
  };

  const setAnswer = (key: string, value: SurveyAnswers[string] | undefined) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const cleanedAnswers = (): SurveyAnswers => {
    const result: SurveyAnswers = {};
    for (const [key, value] of Object.entries(answers)) {
      if (typeof value === "string" && value.trim() === "") continue;
      result[key] = typeof value === "string" ? value.trim() : value;
    }
    return result;
  };

  const handleSubmit = async () => {
    if (!data || isSubmitting) return;
    const questions = data.definition.sections.flatMap((s) => s.questions);
    const allErrors = validateQuestions(questions, cleanedAnswers(), data.definition);
    setErrors(allErrors);
    if (Object.keys(allErrors).length) {
      focusFirstInvalid();
      return;
    }
    try {
      await submitSurvey({ roundId, answers: cleanedAnswers() }).unwrap();
      setSubmitted(true);
      window.scrollTo({ top: 0 });
    } catch (err: unknown) {
      const e = err as { data?: { code?: string; fields?: Record<string, string> } };
      if (e.data?.code === "ALREADY_RESPONDED" || e.data?.code === "NO_OPEN_ROUND") {
        refetch();
        return;
      }
      if (e.data?.fields) {
        const mapped: Record<string, SurveyError> = {};
        for (const key of Object.keys(e.data.fields)) {
          const q = questions.find((x) => x.key === key);
          if (q) mapped[key] = { code: q.type === "rating" ? "rating" : q.type === "single_choice" ? "choose" : "required" };
        }
        if (Object.keys(mapped).length) {
          setErrors(mapped);
          focusFirstInvalid();
          return;
        }
      }
      // Not a field problem (server or network failure)
      toast.error(t("errors.submitFailed"));
    }
  };

  /* ---------------- States other than the form ---------------- */

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 sm:p-6" aria-hidden>
        <div className="dark:border-border dark:bg-card h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="dark:border-border dark:bg-card h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  const status = (loadError as { status?: number } | undefined)?.status;
  if (loadError || !data) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        <div role="alert" className="dark:border-border dark:bg-card flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-6">
          <h1 className="dark:text-foreground text-xl font-bold text-slate-900">
            {status === 404 ? "This survey is not open" : status === 403 ? "This survey is for Ministry staff" : "The survey could not be loaded"}
          </h1>
          <p className="dark:text-muted-foreground text-sm text-slate-600">
            {status === 404 ? "The round may have closed. Open surveys are listed on the Surveys page." : "Please try again in a moment."}
          </p>
          <div className="flex gap-3">
            <Link href="/surveys" className="dark:border-border inline-flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm">Back to surveys</Link>
            {status !== 404 && status !== 403 && (
              <Button type="button" variant="outline" onClick={() => refetch()}>Try again</Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (submitted || data.has_responded) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        <div role="status" className="dark:border-border dark:bg-card flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-white p-8 text-center">
          <CheckCircle2 aria-hidden className="dark:text-green-300 h-14 w-14 text-green-700" />
          <h1 className="dark:text-foreground text-2xl font-bold text-slate-900">{submitted ? "Thank you!" : "You have already answered this round"}</h1>
          <p className="dark:text-muted-foreground max-w-lg text-sm leading-relaxed text-slate-600">
            Your answers were recorded anonymously. The system keeps only the fact that you answered — never which answers are yours.
          </p>
          <Link href="/surveys" className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            Back to surveys
          </Link>
        </div>
      </div>
    );
  }

  /* ---------------- The questionnaire ---------------- */

  const { definition, survey, round } = data;
  const description = lang === "am" ? survey.description_am || survey.description : survey.description;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 sm:p-6">
      <section className="dark:border-border dark:bg-card flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:flex-row lg:justify-between">
        <div className="flex flex-col gap-3 lg:max-w-2xl">
          <h1 lang={lang} className="dark:text-foreground text-2xl font-bold text-slate-900">{title}</h1>
          {description && <p lang={lang} className="dark:text-muted-foreground text-sm leading-relaxed text-slate-600">{description}</p>}
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-primary/10 px-3 py-1 font-medium text-primary">Round: {round.name}</span>
            {round.closes_at && <span className="dark:bg-amber-950/60 dark:text-amber-300 rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-900">Closes {formatDate(round.closes_at)}</span>}
          </div>
          <div role="group" aria-label="Question language" className="flex items-center gap-2 text-sm">
            <span className="dark:text-muted-foreground text-slate-600">Questions in:</span>
            {(["am", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
                className={`h-9 rounded-lg border px-3 ${lang === l ? "border-primary bg-primary/10 font-semibold text-primary" : "dark:border-border dark:bg-card dark:text-foreground border-slate-300 bg-white text-slate-700"}`}
              >
                {l === "am" ? "አማርኛ" : "English"}
              </button>
            ))}
          </div>
        </div>
        <div className="dark:border-green-400/40 dark:bg-green-950/60 flex gap-3 rounded-lg border border-green-200 bg-green-50 p-4 lg:max-w-xs">
          <ShieldCheck aria-hidden className="dark:text-green-300 h-6 w-6 shrink-0 text-green-700" />
          <div className="flex flex-col gap-1.5">
            <span className="dark:text-green-300 text-sm font-semibold text-green-900">Your answers are anonymous</span>
            <span className="dark:text-green-300 text-[13px] leading-relaxed text-green-900/80">
              The system records only that you responded — never which answers are yours. Results never show groups smaller than 5 people.
            </span>
          </div>
        </div>
      </section>

      {definition.sections.map((section) => {
        const ratings = section.questions.filter((q): q is RatingQuestion => q.type === "rating");
        const answered = ratings.filter((q) => typeof answers[q.key] === "number").length;
        return (
          <section key={section.key} className="dark:border-border dark:bg-card flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby={`section-${section.key}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`section-${section.key}`} lang={lang} className="dark:text-foreground text-lg font-bold text-slate-900">
                {pickText(section.title, lang)}
              </h2>
              {ratings.length > 0 && <span className="dark:text-muted-foreground text-sm text-slate-600">{answered} of {ratings.length} answered</span>}
            </div>
            {ratings.length > 0 && (
              <p lang={lang} className="dark:text-muted-foreground text-sm text-slate-600">
                {Object.keys(definition.scale.labels).map((k) => `${k} = ${pickText(definition.scale.labels[k], lang)}`).join(" · ")}
              </p>
            )}

            {/* Desktop: rating statements as one grid, like the paper form */}
            {!isMobile && ratings.length > 0 && (
              <RatingGrid
                questions={ratings}
                answers={answers}
                onChange={(key, v) => setAnswer(key, v)}
                errors={Object.fromEntries(ratings.map((q) => [q.key, errorText(q.key)]))}
                scale={definition.scale}
                locale={lang}
                disabled={isSubmitting}
              />
            )}

            {section.questions.map((q, index) => {
              if (q.type === "rating" && !isMobile) return null;
              if (q.type === "department_rating" && !isMobile) {
                return (
                  <DepartmentRatingGrid
                    key={q.key}
                    question={q as DepartmentRatingQuestion}
                    value={answers[q.key] as Record<string, number | "not_used"> | undefined}
                    onChange={(v) => setAnswer(q.key, v)}
                    error={errorText(q.key)}
                    scale={definition.scale}
                    locale={lang}
                    notUsedLabel={t("notUsed")}
                    disabled={isSubmitting}
                  />
                );
              }
              return (
                <div key={q.key} lang={lang}>
                  <DynamicFieldRenderer
                    question={q}
                    number={q.type === "rating" ? ratings.indexOf(q as RatingQuestion) + 1 : undefined}
                    value={answers[q.key]}
                    onChange={(v) => setAnswer(q.key, v)}
                    error={errorText(q.key)}
                    scale={definition.scale}
                    locale={lang}
                    disabled={isSubmitting}
                  />
                  {index === 0 && q.type === "single_choice" && <span className="sr-only">{t("preferNotHint")}</span>}
                </div>
              );
            })}
          </section>
        );
      })}

      <div className="flex flex-col-reverse gap-3 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <span className="dark:text-muted-foreground text-sm text-slate-600">You can submit once per round.</span>
        <div className="flex gap-3">
          <Link href="/surveys" className="dark:border-border dark:bg-card dark:hover:bg-accent inline-flex h-11 items-center rounded-lg border border-slate-300 bg-white px-5 text-sm hover:bg-slate-50">Cancel</Link>
          <Button type="button" onClick={handleSubmit} disabled={isSubmitting} className="h-11 bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            {isSubmitting ? "Submitting..." : "Submit anonymously"}
          </Button>
        </div>
      </div>
    </div>
  );
}
