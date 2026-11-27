"use client";

import { cn } from "@/lib/utils";
import { FieldMessage } from "@/components/ui/field";
import type { DepartmentRatingQuestion, RatingQuestion, SurveyAnswers, SurveyScale } from "@/redux/types/survey";
import { pickText } from "./SurveyQuestionField";

/**
 * Desktop grid for rating questions: one row per statement, one radio column
 * per scale level (the layout of the paper form). Phones use the cards in
 * SurveyQuestionField instead.
 */

interface RatingGridProps {
  questions: RatingQuestion[];
  answers: SurveyAnswers;
  onChange: (key: string, value: number) => void;
  errors: Record<string, string | undefined>;
  scale: SurveyScale;
  locale: string;
  disabled?: boolean;
}

const levelsOf = (scale: SurveyScale) => {
  const levels: number[] = [];
  for (let v = scale.min; v <= scale.max; v += 1) levels.push(v);
  return levels;
};

export function RatingGrid({ questions, answers, onChange, errors, scale, locale, disabled }: RatingGridProps) {
  const levels = levelsOf(scale);
  return (
    <div className="dark:border-border overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr className="dark:bg-muted dark:text-muted-foreground bg-slate-50 text-slate-600">
            <th scope="col" className="w-12 px-3 py-3 text-left font-semibold">#</th>
            <th scope="col" className="px-3 py-3 text-left font-semibold">{locale === "am" ? "የመመዘኛ መስፈርቶች" : "Statement"}</th>
            {levels.map((level) => (
              <th key={level} scope="col" className="w-[84px] px-1 py-3 text-center text-xs font-semibold leading-tight">
                {level}
                <br />
                {pickText(scale.labels[String(level)], locale)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {questions.map((q, index) => {
            const error = errors[q.key];
            const messageId = `q-${q.key}-message`;
            return (
              <tr key={q.key} className={cn("dark:border-border border-t border-slate-200", error && "dark:bg-red-950/60 bg-red-50/60")}>
                <td className="dark:text-muted-foreground px-3 py-3 align-top text-slate-500">{index + 1}</td>
                <th scope="row" className="dark:text-foreground px-3 py-3 text-left font-normal leading-relaxed text-slate-900">
                  {pickText(q.label, locale)}
                  <FieldMessage id={messageId} message={error} className="mt-1.5" />
                </th>
                {levels.map((level, i) => (
                  <td key={level} className="p-0 text-center">
                    <label className="flex min-h-12 min-w-11 cursor-pointer items-center justify-center">
                      <input
                        type="radio"
                        name={`grid-${q.key}`}
                        checked={answers[q.key] === level}
                        onChange={() => onChange(q.key, level)}
                        disabled={disabled}
                        aria-label={`${index + 1}: ${level} — ${pickText(scale.labels[String(level)], locale)}`}
                        aria-invalid={i === 0 && error ? true : undefined}
                        aria-describedby={error ? messageId : undefined}
                        className="h-5 w-5 accent-primary"
                      />
                    </label>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface DepartmentGridProps {
  question: DepartmentRatingQuestion;
  value: Record<string, number | "not_used"> | undefined;
  onChange: (value: Record<string, number | "not_used">) => void;
  error?: string;
  scale: SurveyScale;
  locale: string;
  notUsedLabel: string;
  disabled?: boolean;
}

export function DepartmentRatingGrid({ question, value, onChange, error, scale, locale, notUsedLabel, disabled }: DepartmentGridProps) {
  const levels = levelsOf(scale);
  const ratings = value ?? {};
  const messageId = `q-${question.key}-message`;
  const columns: (number | "not_used")[] = question.allowNotUsed ? [...levels, "not_used"] : levels;
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0" aria-describedby={error ? messageId : undefined}>
      <legend className="dark:text-foreground mb-1 p-0 text-[15px] font-semibold text-slate-900">{pickText(question.label, locale)}</legend>
      <div className="dark:border-border overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="dark:bg-muted dark:text-muted-foreground bg-slate-50 text-slate-600">
              <th scope="col" className="px-3 py-3 text-left font-semibold">{locale === "am" ? "የሥራ ክፍል" : "Department"}</th>
              {columns.map((c) => (
                <th key={c} scope="col" className="w-[76px] px-1 py-3 text-center text-xs font-semibold">
                  {c === "not_used" ? notUsedLabel : c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {question.items.map((item, itemIndex) => (
              <tr key={item.key} className="dark:border-border border-t border-slate-200">
                <th scope="row" className="dark:text-foreground px-3 py-3 text-left font-medium text-slate-900">{pickText(item.label, locale)}</th>
                {columns.map((c, i) => (
                  <td key={c} className="p-0 text-center">
                    <label className="flex min-h-12 min-w-11 cursor-pointer items-center justify-center">
                      <input
                        type="radio"
                        name={`dept-${question.key}-${item.key}`}
                        checked={ratings[item.key] === c}
                        onChange={() => onChange({ ...ratings, [item.key]: c })}
                        disabled={disabled}
                        aria-label={`${pickText(item.label, locale)}: ${c === "not_used" ? notUsedLabel : c}`}
                        aria-invalid={itemIndex === 0 && i === 0 && error ? true : undefined}
                        className="h-5 w-5 accent-primary"
                      />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FieldMessage id={messageId} message={error} />
    </fieldset>
  );
}
