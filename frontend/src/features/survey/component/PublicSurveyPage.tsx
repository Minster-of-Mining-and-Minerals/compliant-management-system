"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, QrCode, ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import PublicPageBanner from "@/components/layout/PublicPageBanner";
import CaptchaField, { type CaptchaFieldHandle } from "@/components/common/CaptchaField";
import { useGetSectorNodesQuery } from "@/redux/api/sectorNodeApi";
import {
  useGetPublicSurveyQuery,
  useListPublicSurveysQuery,
  useSubmitPublicSurveyMutation,
} from "@/redux/api/surveyApi";
import type { SurveyAnswers, SurveyQuestion } from "@/redux/types/survey";
import { localizedName } from "@/utils/localizedName";
import { pickText } from "./SurveyQuestionField";
import DynamicFieldRenderer from "../components/DynamicFieldRenderer";
import { validateQuestions, type SurveyError } from "../validateSurveyAnswers";

const DEFAULT_SURVEY_CODE = "external_satisfaction";

/** Copy of an object without one key */
const without = <T extends Record<string, unknown>>(obj: T, key: string): T => {
  const copy = { ...obj };
  delete copy[key];
  return copy;
};

type SectorNode = { sector_node_id: string; parent_id: string | null; name: string; name_am?: string | null; children?: SectorNode[] };

export default function PublicSurveyPage() {
  const t = useTranslations("Survey");
  const tCaptcha = useTranslations("Captcha");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const qr = searchParams.get("qr");
  const requestedCode = searchParams.get("code");

  const { data: openPublicForms = [] } = useListPublicSurveysQuery(undefined, {
    skip: Boolean(requestedCode),
  });
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const surveyCode = useMemo(() => {
    if (requestedCode) return requestedCode;
    if (selectedCode && openPublicForms.some((f) => f.code === selectedCode)) return selectedCode;
    if (openPublicForms.some((f) => f.code === DEFAULT_SURVEY_CODE)) return DEFAULT_SURVEY_CODE;
    return openPublicForms[0]?.code ?? DEFAULT_SURVEY_CODE;
  }, [requestedCode, selectedCode, openPublicForms]);

  const storageKey = `survey_progress_${surveyCode}`;

  const { data, isLoading, error: loadError, refetch } = useGetPublicSurveyQuery({ code: surveyCode, qr });
  const [submitSurvey, { isLoading: isSubmitting }] = useSubmitPublicSurveyMutation();

  // Sector tree for the department picker (same public list the complaint form uses)
  const { data: sectorResponse } = useGetSectorNodesQuery({ limit: 1000 }, { skip: Boolean(data?.department) });
  const sectors: SectorNode[] = useMemo(() => {
    const nodes: SectorNode[] = (sectorResponse as { data?: SectorNode[] } | undefined)?.data ?? [];
    return nodes.filter((n) => n.parent_id === null).flatMap((root) => root.children ?? []);
  }, [sectorResponse]);

  // ── Restore survey progress from sessionStorage (survives locale switches) ──
  const savedState = useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as { step?: number; answers?: SurveyAnswers; sectorId?: string; departmentId?: string }) : null;
    } catch { return null; }
  }, [storageKey]);

  const [step, setStep] = useState(savedState?.step ?? 0);
  const [answers, setAnswers] = useState<SurveyAnswers>(savedState?.answers ?? {});
  const [errors, setErrors] = useState<Record<string, SurveyError>>({});
  const [sectorId, setSectorId] = useState(savedState?.sectorId ?? "");
  const [departmentId, setDepartmentId] = useState(savedState?.departmentId ?? "");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState<string | undefined>();
  const [submitted, setSubmitted] = useState(false);
  const captchaRef = useRef<CaptchaFieldHandle>(null);

  // ── Persist survey progress to sessionStorage on every change ──
  const persistProgress = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ step, answers, sectorId, departmentId }));
    } catch { /* quota exceeded – ignore */ }
  }, [storageKey, step, answers, sectorId, departmentId]);

  useEffect(() => { persistProgress(); }, [persistProgress]);

  // Clear saved progress after successful submission
  useEffect(() => {
    if (submitted && typeof window !== "undefined") {
      sessionStorage.removeItem(storageKey);
    }
  }, [submitted, storageKey]);

  const sections = data?.definition.sections ?? [];
  const isLastStep = step === sections.length - 1;
  const departments = sectors.find((s) => s.sector_node_id === sectorId)?.children ?? [];

  /** Answers as sent: the QR department wins; the picker uses the department, else the sector. */
  const effectiveAnswers = (): SurveyAnswers => {
    const result: SurveyAnswers = {};
    for (const [key, value] of Object.entries(answers)) {
      if (typeof value === "string" && value.trim() === "") continue;
      result[key] = typeof value === "string" ? value.trim() : value;
    }
    const picked = data?.department?.sector_node_id || departmentId || sectorId;
    for (const section of sections) {
      for (const q of section.questions) {
        if (q.type === "department_picker" && picked) result[q.key] = picked;
      }
    }
    return result;
  };

  const errorText = (key: string) => {
    const e = errors[key];
    if (!e) return undefined;
    if (e.code === "custom" && e.message) return e.message;
    return t(`errors.${e.code}`, { max: e.max ?? 0 });
  };

  const setAnswer = (key: string, value: SurveyAnswers[string] | undefined) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
    setErrors((prev) => (prev[key] ? without(prev, key) : prev));
  };

  const goToStep = (index: number) => {
    setStep(index);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const checkStep = (index: number) => {
    if (!data) return false;
    const stepErrors = validateQuestions(sections[index].questions, effectiveAnswers(), data.definition);
    setErrors((prev) => ({ ...prev, ...stepErrors }));
    if (Object.keys(stepErrors).length) {
      focusFirstInvalid();
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (checkStep(step)) goToStep(step + 1);
  };

  const handleSubmit = async () => {
    if (!data || isSubmitting) return;

    // Re-check every step; jump to the first one with a problem
    for (let i = 0; i < sections.length; i += 1) {
      const stepErrors = validateQuestions(sections[i].questions, effectiveAnswers(), data.definition);
      if (Object.keys(stepErrors).length) {
        setErrors(stepErrors);
        if (i !== step) setStep(i);
        focusFirstInvalid();
        return;
      }
    }
    if (!captchaToken) {
      setCaptchaError(tCaptcha("required"));
      focusFirstInvalid();
      return;
    }

    try {
      await submitSurvey({
        code: surveyCode,
        round_id: data.round.round_id,
        answers: effectiveAnswers(),
        qr,
        altcha: captchaToken,
      }).unwrap();
      setSubmitted(true);
      window.scrollTo({ top: 0 });
    } catch (err: unknown) {
      const e = err as { status?: number; data?: { code?: string; fields?: Record<string, string> } };
      if (e.data?.code === "CAPTCHA_FAILED") {
        setCaptchaError(tCaptcha("failed"));
        focusFirstInvalid();
      } else if (e.data?.fields) {
        // Server-side answer errors go under their questions, on the right step
        const questions = sections.flatMap((s) => s.questions);
        const mapped: Record<string, SurveyError> = {};
        for (const key of Object.keys(e.data.fields)) {
          const q = questions.find((x) => x.key === key);
          if (!q) continue;
          mapped[key] = {
            code: q.type === "rating" ? "rating" : q.type === "single_choice" ? "choose" : q.type === "department_picker" ? "department" : "required",
          };
        }
        if (Object.keys(mapped).length) {
          setErrors(mapped);
          const firstStep = sections.findIndex((s) => s.questions.some((q) => mapped[q.key]));
          if (firstStep >= 0 && firstStep !== step) setStep(firstStep);
          focusFirstInvalid();
        } else {
          toast.error(t("errors.submitFailed"));
        }
      } else if (e.data?.code === "NO_OPEN_ROUND") {
        refetch();
      } else {
        // Server or network failure: not a field problem, so a toast is right
        toast.error(t("errors.submitFailed"));
      }
    } finally {
      // Each CAPTCHA token works once
      captchaRef.current?.reset();
    }
  };

  const title = data ? (locale === "am" ? data.survey.title_am || data.survey.title : data.survey.title) : t("breadcrumb");
  const subtitle = data ? (locale === "am" ? data.survey.description_am || data.survey.description : data.survey.description) ?? undefined : undefined;

  /* ---------------- States other than the form ---------------- */

  const loadStatus = (loadError as { status?: number } | undefined)?.status;
  const isClosed = loadStatus === 404;

  if (isLoading) {
    return (
      <>
        <PublicPageBanner title={t("breadcrumb")} breadcrumb={t("breadcrumb")} />
        <main className="relative z-10 mx-auto -mt-20 w-full max-w-2xl px-4 pb-16">
          <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" aria-hidden />
        </main>
      </>
    );
  }

  if (loadError || !data) {
    return (
      <>
        <PublicPageBanner title={t("breadcrumb")} breadcrumb={t("breadcrumb")} />
        <main className="relative z-10 mx-auto -mt-20 w-full max-w-2xl px-4 pb-16">
          <div role="status" className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/10 sm:p-8">
            <h2 className="text-xl font-bold text-slate-900">{isClosed ? t("closed.title") : t("loadError.title")}</h2>
            {isClosed && <p className="text-base leading-relaxed text-slate-600">{t("closed.text")}</p>}
            <div className="flex flex-wrap gap-3">
              {!isClosed && (
                <Button type="button" onClick={() => refetch()} className="h-12 bg-primary px-6 text-base text-white">
                  {t("loadError.retry")}
                </Button>
              )}
              <Link href="/complaint" className="inline-flex h-12 items-center rounded-md border border-slate-300 bg-white px-6 text-base text-slate-800 hover:bg-slate-50">
                {t("thanks.complaintCta")}
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (submitted) {
    return (
      <>
        <PublicPageBanner title={title} breadcrumb={t("breadcrumb")} />
        <main className="relative z-10 mx-auto -mt-20 w-full max-w-2xl px-4 pb-16">
          <div role="status" className="flex flex-col items-center gap-5 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl shadow-slate-900/10 sm:p-10">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-green-50">
              <Check aria-hidden className="h-10 w-10 text-green-700" strokeWidth={2.4} />
            </span>
            <h2 className="text-2xl font-bold text-slate-900">{t("thanks.title")}</h2>
            <p className="text-base leading-relaxed text-slate-600">{t("thanks.text")}</p>
            <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-4 py-3 text-left text-sm leading-relaxed text-slate-600">
              <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              {t("thanks.anonymous")}
            </p>
            <div className="flex w-full flex-col gap-3 rounded-xl border border-golden-bright/60 bg-amber-50 p-4 text-left">
              <span className="text-base font-semibold text-slate-900">{t("thanks.complaintTitle")}</span>
              <span className="text-sm leading-relaxed text-slate-600">{t("thanks.complaintText")}</span>
              <Link href="/complaint" className="inline-flex h-11 items-center justify-center rounded-md bg-golden-deep px-5 text-base font-semibold text-white hover:bg-golden-deep/90">
                {t("thanks.complaintCta")}
              </Link>
            </div>
            <Link href="/" className="text-base font-semibold text-primary hover:underline">
              {t("thanks.home")}
            </Link>
          </div>
        </main>
      </>
    );
  }

  /* ---------------- The questionnaire ---------------- */

  const section = sections[step];
  const ratingQuestions = section.questions.filter((q) => q.type === "rating");
  const answeredRatings = ratingQuestions.filter((q) => typeof answers[q.key] === "number").length;
  const ratingNumbers = new Map(ratingQuestions.map((q, i) => [q.key, i + 1]));

  const renderDepartmentPicker = (q: SurveyQuestion) => {
    if (data.department) {
      return (
        <div key={q.key} className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-slate-900">{pickText(q.label, locale)}</span>
          <div className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-3 text-base">{localizedName(data.department, locale)}</div>
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <QrCode aria-hidden className="h-3.5 w-3.5" />
            {t("fromQr")}
          </span>
        </div>
      );
    }
    return (
      <div key={q.key} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          value={sectorId}
          onValueChange={(v) => {
            setSectorId(v);
            setDepartmentId("");
            setErrors((prev) => without(prev, q.key));
          }}
        >
          <Field label={t("sector")} required={q.required} error={errorText(q.key)} labelClassName="text-sm font-semibold text-slate-900">
            <SelectTrigger className="h-12 w-full text-base sm:text-sm">
              <SelectValue placeholder={t("sectorPlaceholder")} />
            </SelectTrigger>
          </Field>
          <SelectContent>
            {sectors.map((s) => (
              <SelectItem key={s.sector_node_id} value={s.sector_node_id}>
                {localizedName(s, locale)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={departmentId} onValueChange={setDepartmentId} disabled={!sectorId || departments.length === 0}>
          <Field label={t("department")} labelClassName="text-sm font-semibold text-slate-900">
            <SelectTrigger className="h-12 w-full text-base sm:text-sm">
              <SelectValue placeholder={sectorId && departments.length === 0 ? t("noDepartments") : t("departmentPlaceholder")} />
            </SelectTrigger>
          </Field>
          <SelectContent>
            {departments.map((d) => (
              <SelectItem key={d.sector_node_id} value={d.sector_node_id}>
                {localizedName(d, locale)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  };

  return (
    <>
      <PublicPageBanner title={title} subtitle={subtitle} breadcrumb={t("breadcrumb")} />

      <main className="relative z-10 mx-auto -mt-20 w-full max-w-2xl px-4 pb-16">
        {!requestedCode && !qr && openPublicForms.length > 1 && (
          <div className="mb-3 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white/95 p-2.5 shadow-sm backdrop-blur">
            {openPublicForms.map((f) => {
              const active = f.code === surveyCode;
              const fTitle = locale === "am" ? f.title_am || f.title : f.title;
              return (
                <button
                  key={f.code}
                  type="button"
                  onClick={() => {
                    setSelectedCode(f.code);
                    setStep(0);
                    setErrors({});
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active ? "bg-primary text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {fTitle}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/10 sm:p-8">
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm leading-relaxed text-slate-700">
            <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-golden-deep" />
            {t("anonymous")}
          </p>

          <div className="flex flex-col gap-2">
            <div className="flex justify-between gap-3 text-sm text-slate-600">
              <span>{t("stepOf", { current: step + 1, total: sections.length })}</span>
              <span>{ratingQuestions.length ? t("answered", { count: answeredRatings, total: ratingQuestions.length }) : t("duration")}</span>
            </div>
            <div
              className="h-1.5 rounded-full bg-slate-200"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={sections.length}
              aria-valuenow={step + 1}
              aria-label={t("stepOf", { current: step + 1, total: sections.length })}
            >
              <div className="h-1.5 rounded-full bg-primary transition-all motion-reduce:transition-none" style={{ width: `${((step + 1) / sections.length) * 100}%` }} />
            </div>
          </div>

          <section className="flex flex-col gap-5" aria-labelledby="survey-section-title">
            <div className="flex flex-col gap-1">
              <h2 id="survey-section-title" className="text-lg font-bold text-slate-900">
                {pickText(section.title, locale)}
              </h2>
              {ratingQuestions.length > 0 && <p className="text-sm text-slate-600">{t("scaleHint")}</p>}
              {section.questions.some((q) => q.type === "single_choice") && <p className="text-sm text-slate-600">{t("preferNotHint")}</p>}
              {section.questions.every((q) => !q.required) && <p className="text-sm text-slate-600">{t("optional")}</p>}
            </div>

            {section.questions.map((q) => {
              if (q.type === "department_picker") return renderDepartmentPicker(q);
              return (
                <DynamicFieldRenderer
                  key={q.key}
                  question={q}
                  number={ratingNumbers.get(q.key)}
                  value={answers[q.key]}
                  onChange={(v) => setAnswer(q.key, v)}
                  error={errorText(q.key)}
                  scale={data.definition.scale}
                  locale={locale}
                  disabled={isSubmitting}
                />
              );
            })}
          </section>

          {isLastStep && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-slate-600">{tCaptcha("hint")}</p>
              <CaptchaField
                ref={captchaRef}
                error={captchaError}
                onChange={(token) => {
                  setCaptchaToken(token);
                  if (token) setCaptchaError(undefined);
                }}
              />
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-between">
            {step > 0 ? (
              <Button type="button" variant="outline" onClick={() => goToStep(step - 1)} disabled={isSubmitting} className="h-12 text-base">
                <ArrowLeft aria-hidden className="h-4 w-4" />
                {t("back")}
              </Button>
            ) : (
              <span />
            )}
            {isLastStep ? (
              <Button type="button" onClick={handleSubmit} disabled={isSubmitting} className="h-12 bg-golden-deep text-base text-white hover:bg-golden-deep/90 sm:min-w-48">
                {isSubmitting ? t("submitting") : t("submit")}
              </Button>
            ) : (
              <Button type="button" onClick={handleNext} className="h-12 bg-primary text-base text-white hover:bg-primary/90 sm:min-w-40">
                {t("next")}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
