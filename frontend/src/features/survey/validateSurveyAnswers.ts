import type { SurveyAnswers, SurveyDefinition, SurveyQuestion } from "@/redux/types/survey";
import { getFieldMeta } from "./fields/fieldRegistry";

/**
 * Client-side mirror of backend/services/survey/answerValidator.js + fieldRegistry.js.
 * Keeps existing SurveyError codes for legacy i18n messages while supporting
 * custom dynamic validation messages for all new field types.
 */

export type SurveyErrorCode =
  | "required"
  | "choose"
  | "rating"
  | "department"
  | "tooLong"
  | "custom";

export interface SurveyError {
  code: SurveyErrorCode;
  max?: number;
  message?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s\-().]{7,20}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;

const isEmpty = (v: unknown) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" && v.trim() === "") ||
  (Array.isArray(v) && v.length === 0);

const customErr = (message: string): SurveyError => ({ code: "custom", message });

export const validateQuestion = (
  q: SurveyQuestion,
  value: SurveyAnswers[string] | undefined,
  definition: SurveyDefinition,
): SurveyError | null => {
  const meta = getFieldMeta(q.type);
  if (meta?.isDisplayOnly || q.hidden) return null;

  if (isEmpty(value)) {
    if (!q.required) return null;
    if (q.validationMessages?.required?.en) {
      return customErr(q.validationMessages.required.en);
    }
    return {
      code:
        q.type === "department_picker"
          ? "department"
          : q.type === "rating" || q.type === "star_rating" || q.type === "likert"
            ? "rating"
            : q.type === "single_choice"
              ? "choose"
              : "required",
    };
  }

  const { min, max } = definition.scale;
  const v = q.validation || {};

  switch (q.type) {
    case "single_choice":
    case "dropdown":
    case "searchable_dropdown":
      return q.options.some((o) => o.value === value) ? null : { code: "choose" };

    case "multiple_choice":
    case "multi_select": {
      if (!Array.isArray(value)) return { code: "choose" };
      if (v.minSelected && value.length < v.minSelected) {
        return customErr(`Select at least ${v.minSelected} options.`);
      }
      if (v.maxSelected && value.length > v.maxSelected) {
        return customErr(`Select at most ${v.maxSelected} options.`);
      }
      return null;
    }

    case "rating":
    case "likert":
      return Number.isInteger(value) && (value as number) >= min && (value as number) <= max
        ? null
        : { code: "rating" };

    case "star_rating": {
      const stars = q.maxStars ?? max;
      return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= stars
        ? null
        : { code: "rating" };
    }

    case "department_picker":
      return typeof value === "string" ? null : { code: "department" };

    case "department_rating": {
      if (typeof value !== "object") return { code: "rating" };
      const entries = Object.entries(value as Record<string, unknown>).filter(([, val]) => !isEmpty(val));
      if (q.required && entries.length === 0) return { code: "required" };
      const ok = entries.every(([, val]) =>
        val === "not_used" ? Boolean(q.allowNotUsed) : Number.isInteger(val) && (val as number) >= min && (val as number) <= max,
      );
      return ok ? null : { code: "rating" };
    }

    case "matrix": {
      if (typeof value !== "object" || Array.isArray(value)) return customErr("Complete the matrix.");
      if (q.required && Object.keys(value as Record<string, unknown>).length < q.rows.length) {
        return customErr("Please answer every row.");
      }
      return null;
    }

    case "text":
    case "short_text":
    case "long_text":
    case "password": {
      const str = String(value).trim();
      const limit = v.maxLength ?? q.maxLength ?? 2000;
      if (v.minLength && str.length < v.minLength) {
        return customErr(`Must be at least ${v.minLength} characters.`);
      }
      if (str.length > limit) {
        return q.type === "text" ? { code: "tooLong", max: limit } : customErr(`Must be at most ${limit} characters.`);
      }
      if (v.pattern) {
        try {
          if (!new RegExp(v.pattern).test(str)) {
            return customErr(q.validationMessages?.pattern?.en || "Does not match the required format.");
          }
        } catch {
          // ignore invalid regex
        }
      }
      return null;
    }

    case "number":
    case "decimal": {
      const num = typeof value === "number" ? value : Number(value);
      if (typeof value === "boolean" || value === "" || Number.isNaN(num)) {
        return customErr("Enter a valid number.");
      }
      if ((q.type === "number" || v.integerOnly) && !Number.isInteger(num)) {
        return customErr("Enter a whole number.");
      }
      if (v.min !== undefined && num < v.min) return customErr(`Minimum value is ${v.min}.`);
      if (v.max !== undefined && num > v.max) return customErr(`Maximum value is ${v.max}.`);
      return null;
    }

    case "email":
      return EMAIL_RE.test(String(value).trim()) ? null : customErr("Enter a valid email address.");

    case "phone":
      return PHONE_RE.test(String(value).trim()) ? null : customErr("Enter a valid phone number.");

    case "url": {
      try {
        const u = new URL(String(value).trim());
        return u.protocol === "http:" || u.protocol === "https:" ? null : customErr("Enter a valid URL (http:// or https://).");
      } catch {
        return customErr("Enter a valid URL (http:// or https://).");
      }
    }

    case "checkbox":
      return q.required && value !== true ? { code: "required" } : null;

    case "date": {
      const str = String(value);
      if (!DATE_RE.test(str)) return customErr("Enter a valid date.");
      const today = new Date().toISOString().slice(0, 10);
      if (v.minDate && str < v.minDate) return customErr(`Date must be on or after ${v.minDate}.`);
      if (v.maxDate && str > v.maxDate) return customErr(`Date must be on or before ${v.maxDate}.`);
      if (v.futureOnly && str <= today) return customErr("Date must be in the future.");
      if (v.pastOnly && str >= today) return customErr("Date must be in the past.");
      return null;
    }

    case "time":
      return TIME_RE.test(String(value)) ? null : customErr("Enter a valid time.");

    case "date_range": {
      const r = value as { start?: string; end?: string };
      if (!r?.start || !r?.end) return customErr("Select both start and end dates.");
      if (r.end < r.start) return customErr("End date must be on or after start date.");
      return null;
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
