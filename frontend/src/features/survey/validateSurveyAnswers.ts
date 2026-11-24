import type { SurveyAnswers, SurveyDefinition, SurveyQuestion } from "@/redux/types/survey";

/**
 * Client-side copy of backend/services/survey/answerValidator.js, so people see
 * problems under each question before submitting. The server checks again.
 */

export type SurveyErrorCode = "required" | "choose" | "rating" | "department" | "tooLong";

export interface SurveyError {
  code: SurveyErrorCode;
  max?: number;
}

const isEmpty = (v: unknown) =>
  v === undefined || v === null || (typeof v === "string" && v.trim() === "");

export const validateQuestion = (
  q: SurveyQuestion,
  value: SurveyAnswers[string] | undefined,
  definition: SurveyDefinition,
): SurveyError | null => {
  if (isEmpty(value)) {
    if (!q.required) return null;
    return { code: q.type === "department_picker" ? "department" : q.type === "rating" ? "rating" : q.type === "single_choice" ? "choose" : "required" };
  }

  const { min, max } = definition.scale;
  switch (q.type) {
    case "single_choice":
      return q.options.some((o) => o.value === value) ? null : { code: "choose" };
    case "rating":
      return Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? null : { code: "rating" };
    case "department_picker":
      return typeof value === "string" ? null : { code: "department" };
    case "department_rating": {
      if (typeof value !== "object") return { code: "rating" };
      const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => !isEmpty(v));
      if (q.required && entries.length === 0) return { code: "required" };
      const ok = entries.every(([, v]) =>
        v === "not_used" ? Boolean(q.allowNotUsed) : Number.isInteger(v) && (v as number) >= min && (v as number) <= max,
      );
      return ok ? null : { code: "rating" };
    }
    case "text": {
      const limit = q.maxLength ?? 2000;
      return String(value).trim().length > limit ? { code: "tooLong", max: limit } : null;
    }
    default:
      return null;
  }
};

/** Errors for a set of questions, keyed by question key. */
export const validateQuestions = (
  questions: SurveyQuestion[],
  answers: SurveyAnswers,
  definition: SurveyDefinition,
): Record<string, SurveyError> => {
  const errors: Record<string, SurveyError> = {};
  for (const q of questions) {
    const error = validateQuestion(q, answers[q.key], definition);
    if (error) errors[q.key] = error;
  }
  return errors;
};
