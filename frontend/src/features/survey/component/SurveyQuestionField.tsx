"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field, FieldMessage, RequiredMark } from "@/components/ui/field";
import { TextArea } from "@/components/ui/textarea";
import type { Bilingual, SurveyAnswers, SurveyQuestion, SurveyScale } from "@/redux/types/survey";

/** Picks the visitor's language, falling back to the other one. */
export const pickText = (text: Bilingual | undefined | null, locale: string) =>
  !text ? "" : locale === "am" ? text.am || text.en : text.en || text.am;

interface Props {
  question: SurveyQuestion;
  /** Shown before rating questions (1, 2, 3…) */
  number?: number;
  value: SurveyAnswers[string] | undefined;
  onChange: (value: SurveyAnswers[string] | undefined) => void;
  error?: string;
  scale: SurveyScale;
  locale: string;
  disabled?: boolean;
}

const chipClass = (selected: boolean) =>
  cn(
    "min-h-11 rounded-lg border px-4 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50",
    selected
      ? "border-primary bg-primary/10 font-semibold text-primary"
      : "dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-accent border-slate-300 bg-white text-slate-900 hover:bg-slate-50",
  );

const scoreClass = (selected: boolean) =>
  cn(
    "h-12 rounded-lg border text-base transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50",
    selected
      ? "border-primary bg-primary font-bold text-primary-foreground"
      : "dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-accent border-slate-300 bg-white font-medium text-slate-900 hover:bg-slate-50",
  );

export default function SurveyQuestionField({ question, number, value, onChange, error, scale, locale, disabled }: Props) {
  const t = useTranslations("Survey");
  const messageId = `q-${question.key}-message`;
  const levels: number[] = [];
  for (let v = scale.min; v <= scale.max; v += 1) levels.push(v);
  const lowLabel = pickText(scale.labels[String(scale.min)], locale);
  const highLabel = pickText(scale.labels[String(scale.max)], locale);

  switch (question.type) {
    case "single_choice":
      return (
        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0" aria-describedby={error ? messageId : undefined}>
          <legend className="dark:text-foreground mb-2.5 flex items-center gap-1 p-0 text-sm font-semibold text-slate-900">
            {pickText(question.label, locale)}
            {question.required && <RequiredMark />}
          </legend>
          <div className="flex flex-wrap gap-2">
            {question.options.map((option, i) => (
              <button
                key={option.value}
                type="button"
                disabled={disabled}
                aria-pressed={value === option.value}
                aria-invalid={i === 0 && error ? true : undefined}
                onClick={() => onChange(option.value)}
                className={chipClass(value === option.value)}
              >
                {pickText(option.label, locale)}
              </button>
            ))}
          </div>
          <FieldMessage id={messageId} message={error} />
        </fieldset>
      );

    case "rating": {
      const selected = typeof value === "number" ? value : undefined;
      return (
        <fieldset
          className={cn(
            "dark:bg-card m-0 flex flex-col gap-3 rounded-xl border bg-white p-4",
            error ? "border-destructive" : "dark:border-border border-slate-200",
          )}
          aria-describedby={error ? messageId : undefined}
        >
          <legend className="sr-only">
            {number ? `${number}. ` : ""}
            {pickText(question.short ?? question.label, locale)}
          </legend>
          <div className="flex gap-2.5">
            {number !== undefined && (
              <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {number}
              </span>
            )}
            <div className="flex flex-col gap-1">
              {question.short && (
                <span className="dark:text-foreground flex items-center gap-1 text-[15px] font-semibold leading-snug text-slate-900">
                  {pickText(question.short, locale)}
                  {question.required && <RequiredMark />}
                </span>
              )}
              <span className={cn("text-sm leading-relaxed", question.short ? "dark:text-muted-foreground text-slate-600" : "dark:text-foreground font-semibold text-slate-900")}>
                {pickText(question.label, locale)}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {levels.map((level, i) => (
              <button
                key={level}
                type="button"
                disabled={disabled}
                aria-pressed={selected === level}
                aria-label={`${level} — ${pickText(scale.labels[String(level)], locale)}`}
                aria-invalid={i === 0 && error ? true : undefined}
                onClick={() => onChange(level)}
                className={scoreClass(selected === level)}
              >
                {level}
              </button>
            ))}
          </div>
          <div className="dark:text-muted-foreground flex justify-between gap-2 text-xs text-slate-500">
            <span>{lowLabel}</span>
            <span className="text-right">{highLabel}</span>
          </div>
          {selected !== undefined && !error && (
            <span className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              <Check aria-hidden className="h-4 w-4" />
              {pickText(scale.labels[String(selected)], locale)}
            </span>
          )}
          <FieldMessage id={messageId} message={error} />
        </fieldset>
      );
    }

    case "department_rating": {
      const ratings = (value && typeof value === "object" ? value : {}) as Record<string, number | "not_used">;
      const setItem = (itemKey: string, itemValue: number | "not_used") =>
        onChange({ ...ratings, [itemKey]: itemValue });
      return (
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0" aria-describedby={error ? messageId : undefined}>
          <legend className="dark:text-foreground mb-1 flex items-center gap-1 p-0 text-[15px] font-semibold text-slate-900">
            {pickText(question.label, locale)}
            {question.required && <RequiredMark />}
          </legend>
          {question.items.map((item, itemIndex) => (
            <div key={item.key} className="dark:border-border dark:bg-card flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3">
              <span className="dark:text-foreground text-sm font-semibold text-slate-900">{pickText(item.label, locale)}</span>
              <div className={cn("grid gap-1.5", question.allowNotUsed ? "grid-cols-6" : "grid-cols-5")}>
                {levels.map((level, i) => (
                  <button
                    key={level}
                    type="button"
                    disabled={disabled}
                    aria-pressed={ratings[item.key] === level}
                    aria-label={`${pickText(item.label, locale)}: ${level} — ${pickText(scale.labels[String(level)], locale)}`}
                    aria-invalid={itemIndex === 0 && i === 0 && error ? true : undefined}
                    onClick={() => setItem(item.key, level)}
                    className={scoreClass(ratings[item.key] === level)}
                  >
                    {level}
                  </button>
                ))}
                {question.allowNotUsed && (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-pressed={ratings[item.key] === "not_used"}
                    onClick={() => setItem(item.key, "not_used")}
                    className={cn(scoreClass(ratings[item.key] === "not_used"), "px-1 text-xs leading-tight")}
                  >
                    {t("notUsed")}
                  </button>
                )}
              </div>
            </div>
          ))}
          <FieldMessage id={messageId} message={error} />
        </fieldset>
      );
    }

    case "text": {
      const text = typeof value === "string" ? value : "";
      const maxLength = question.maxLength ?? 2000;
      const remaining = maxLength - text.length;
      return (
        <Field
          id={`q-${question.key}`}
          label={pickText(question.label, locale)}
          required={question.required}
          error={error}
          description={remaining < 200 ? t("charactersLeft", { count: Math.max(remaining, 0) }) : undefined}
          labelClassName="dark:text-foreground text-sm font-semibold leading-relaxed text-slate-900"
        >
          <TextArea
            rows={3}
            maxLength={maxLength}
            placeholder=""
            value={text}
            disabled={disabled}
            onChange={(v) => onChange(v)}
            className="w-full rounded-lg text-base sm:text-sm"
          />
        </Field>
      );
    }

    default:
      return null;
  }
}
