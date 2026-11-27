"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pickText } from "../component/SurveyQuestionField";
import DynamicFieldRenderer from "./DynamicFieldRenderer";
import { validateQuestions, type SurveyError } from "../validateSurveyAnswers";
import { evaluateFormLogic } from "../engines/logicEngine";
import { recalculateFormAnswers } from "../engines/calculationEngine";
import type { FieldWidth, SurveyAnswers, SurveyDefinition } from "@/redux/types/survey";

const WIDTH_CLASS: Record<FieldWidth, string> = {
  "25": "sm:col-span-3",
  "33": "sm:col-span-4",
  "50": "sm:col-span-6",
  "66": "sm:col-span-8",
  "75": "sm:col-span-9",
  "100": "sm:col-span-12",
};

interface DynamicFormRendererProps {
  definition: SurveyDefinition;
  locale: string;
  title?: string;
  isPreview?: boolean;
  onSubmit?: (answers: SurveyAnswers) => Promise<void> | void;
}

export default function DynamicFormRenderer({
  definition,
  locale,
  title,
  isPreview = false,
  onSubmit,
}: DynamicFormRendererProps) {
  const [step, setStep] = useState(0);
  const [rawAnswers, setRawAnswers] = useState<SurveyAnswers>(() => {
    const defaults: SurveyAnswers = {};
    for (const s of definition.sections) {
      for (const q of s.questions) {
        if (q.defaultValue !== undefined) defaults[q.key] = q.defaultValue;
        else if (q.type === "repeater" && (q.defaultRecords ?? 1) > 0) {
          defaults[q.key] = Array.from({ length: q.defaultRecords ?? 1 }, () => ({}));
        }
      }
    }
    return defaults;
  });
  const [errors, setErrors] = useState<Record<string, SurveyError>>({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  // Real-time calculation + conditional logic evaluation
  const calculatedAnswers = useMemo(
    () => recalculateFormAnswers(definition, rawAnswers),
    [definition, rawAnswers],
  );
  const logic = useMemo(
    () => evaluateFormLogic(definition, calculatedAnswers),
    [definition, calculatedAnswers],
  );
  const answers = logic.answers;

  const visibleSectionsList = useMemo(
    () => definition.sections.filter((s) => !logic.hiddenSections.has(s.key)),
    [definition.sections, logic.hiddenSections],
  );

  if (!visibleSectionsList.length) {
    return (
      <div className="dark:border-border dark:bg-card dark:text-muted-foreground rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No visible sections.
      </div>
    );
  }

  const layoutMode = definition.appearance?.layoutMode ?? "multi_step";
  const safeStep = Math.min(step, visibleSectionsList.length - 1);
  const renderedSections =
    layoutMode === "single_page" ? visibleSectionsList : [visibleSectionsList[safeStep]];
  const isLastStep =
    layoutMode === "single_page" || logic.endForm || safeStep >= visibleSectionsList.length - 1;

  const formatError = (key: string) => {
    const e = errors[key];
    if (!e) return undefined;
    if (e.message) return e.message;
    switch (e.code) {
      case "required":
        return locale === "am" ? "ይህ መስክ ግዴታ ነው" : "This field is required.";
      case "choose":
        return locale === "am" ? "አንዱን ይምረጡ" : "Please choose an option.";
      case "rating":
        return locale === "am" ? "ደረጃ ይስጡ" : "Please select a rating.";
      case "department":
        return locale === "am" ? "የስራ ክፍል ይምረጡ" : "Please select a department.";
      case "tooLong":
        return `Maximum ${e.max ?? 2000} characters.`;
      default:
        return "Invalid value.";
    }
  };

  const handleFieldChange = (fieldKey: string, val: unknown) => {
    setRawAnswers((prev) => {
      const next = { ...prev, [fieldKey]: val };
      // Reset any dependent dropdowns whose parent changed
      for (const s of definition.sections) {
        for (const q of s.questions) {
          if (q.dataSource?.dependsOn === fieldKey) {
            delete next[q.key];
          }
        }
      }
      return next;
    });
    if (errors[fieldKey]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[fieldKey];
        return copy;
      });
    }
  };

  const validateSectionFields = (questions: typeof visibleSectionsList[0]["questions"]) => {
    const activeQuestions = questions
      .filter((q) => !logic.hiddenFields.has(q.key))
      .map((q) =>
        logic.requiredOverrides.has(q.key)
          ? { ...q, required: logic.requiredOverrides.get(q.key) }
          : q,
      );
    return validateQuestions(activeQuestions, answers, definition);
  };

  const handleNext = () => {
    const current = visibleSectionsList[safeStep];
    const stepErrs = validateSectionFields(current.questions);
    if (Object.keys(stepErrs).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrs }));
      return;
    }
    if (logic.skipToSection) {
      const idx = visibleSectionsList.findIndex((s) => s.key === logic.skipToSection);
      if (idx >= 0) {
        setStep(idx);
        return;
      }
    }
    setStep((s) => Math.min(s + 1, visibleSectionsList.length - 1));
  };

  const handleSubmit = async () => {
    const allErrs: Record<string, SurveyError> = {};
    for (const s of visibleSectionsList) {
      Object.assign(allErrs, validateSectionFields(s.questions));
    }
    for (const rule of definition.crossFieldRules ?? []) {
      if (logic.hiddenFields.has(rule.targetField) || logic.hiddenFields.has(rule.sourceField)) continue;
      const a = answers[rule.targetField];
      const b = answers[rule.sourceField];
      if (a === undefined || a === "" || b === undefined || b === "") continue;
      let ok = true;
      if (rule.operator === "gt") ok = Number(a) > Number(b);
      else if (rule.operator === "gte") ok = Number(a) >= Number(b);
      else if (rule.operator === "lt") ok = Number(a) < Number(b);
      else if (rule.operator === "lte") ok = Number(a) <= Number(b);
      else if (rule.operator === "eq") ok = String(a) === String(b);
      else if (rule.operator === "neq") ok = String(a) !== String(b);
      else if (rule.operator === "after_date") ok = String(a) > String(b);
      else if (rule.operator === "before_date") ok = String(a) < String(b);
      if (!ok) {
        allErrs[rule.targetField] = {
          code: "custom",
          message: pickText(rule.message, locale) || "Cross-field validation failed.",
        };
      }
    }

    if (Object.keys(allErrs).length > 0) {
      setErrors(allErrs);
      return;
    }
    if (isPreview) {
      setPreviewSubmitted(true);
      return;
    }
    if (onSubmit) await onSubmit(answers);
  };

  if (previewSubmitted) {
    return (
      <div className="dark:border-border dark:bg-card flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <CheckCircle2 className="dark:text-green-300 h-12 w-12 text-green-600" />
        <h3 className="dark:text-foreground text-lg font-bold text-slate-900">Preview submission succeeded</h3>
        <p className="dark:text-muted-foreground text-sm text-slate-600">
          Test submissions in preview mode are not saved to the database and do not affect analytics.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setPreviewSubmitted(false);
            setStep(0);
            setRawAnswers({});
            setErrors({});
          }}
        >
          Reset preview
        </Button>
      </div>
    );
  }

  return (
    <div className="dark:border-border dark:bg-card flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      {title && <h2 className="dark:text-foreground text-xl font-bold text-slate-900">{title}</h2>}

      {layoutMode === "multi_step" && visibleSectionsList.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <div className="dark:text-muted-foreground flex justify-between text-xs font-medium text-slate-500">
            <span>
              Step {safeStep + 1} of {visibleSectionsList.length}
            </span>
            <span>{Math.round(((safeStep + 1) / visibleSectionsList.length) * 100)}%</span>
          </div>
          <div className="dark:bg-accent h-1.5 w-full rounded-full bg-slate-200">
            <div
              className="h-1.5 rounded-full bg-primary transition-all"
              style={{ width: `${((safeStep + 1) / visibleSectionsList.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {renderedSections.map((sec) => (
        <div key={sec.key} className="flex flex-col gap-4">
          <div className="dark:border-border flex flex-col gap-1 border-b border-slate-100 pb-2">
            <h3 className="dark:text-foreground text-base font-bold text-slate-900">{pickText(sec.title, locale)}</h3>
            {sec.description && (
              <p className="dark:text-muted-foreground text-sm text-slate-600">{pickText(sec.description, locale)}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            {sec.questions.map((q, qi) => {
              if (logic.hiddenFields.has(q.key)) return null;
              const effectiveQ = {
                ...q,
                required: logic.requiredOverrides.has(q.key)
                  ? logic.requiredOverrides.get(q.key)
                  : q.required,
                disabled: logic.disabledOverrides.has(q.key)
                  ? logic.disabledOverrides.get(q.key)
                  : q.disabled,
              };
              const widthClass = WIDTH_CLASS[q.width ?? "100"];
              if (q.type === "department_picker") {
                return (
                  <div key={q.key} className={cn("col-span-1", widthClass)}>
                    <div className="dark:border-border dark:bg-muted dark:text-muted-foreground rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-sm text-slate-600">
                      <span className="dark:text-foreground font-semibold text-slate-800">{pickText(q.label, locale)}</span>
                      <p className="dark:text-muted-foreground mt-1 text-xs text-slate-500">
                        [Department selector — populated from Ministry sector hierarchy]
                      </p>
                    </div>
                  </div>
                );
              }
              return (
                <div key={q.key} className={cn("col-span-1", widthClass, q.cssClass)}>
                  <DynamicFieldRenderer
                    question={effectiveQ}
                    number={definition.appearance?.showQuestionNumbers ? qi + 1 : undefined}
                    value={answers[q.key]}
                    allAnswers={answers}
                    onChange={(val) => handleFieldChange(q.key, val)}
                    error={formatError(q.key)}
                    scale={definition.scale}
                    locale={locale}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="dark:border-border flex items-center justify-between border-t border-slate-200 pt-4">
        {layoutMode === "multi_step" && safeStep > 0 ? (
          <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            {locale === "am" ? "ተመለስ" : "Back"}
          </Button>
        ) : (
          <span />
        )}

        {isLastStep ? (
          <Button type="button" onClick={handleSubmit} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {pickText(definition.appearance?.submitLabel, locale) || (locale === "am" ? "ላክ" : "Submit")}
          </Button>
        ) : (
          <Button type="button" onClick={handleNext} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {locale === "am" ? "ቀጣይ" : "Next"}
            <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
