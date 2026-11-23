/**
 * Shared form validation rules. They mirror the backend validators
 * (backend/validators/**) so users see the same rule before submitting
 * instead of getting a server error afterwards.
 *
 * Each rule returns an error message, or undefined when the value is valid.
 * Messages are English for now; they move to messages/*.json with the
 * translation step.
 */

/** Same pattern as backend userValidator: +2519XXXXXXXX, +2517XXXXXXXX, 09XXXXXXXX, 07XXXXXXXX */
export const ETHIOPIAN_PHONE_REGEX = /^(\+251|0)(9|7)\d{8}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FormErrors<K extends string> = Partial<Record<K, string>>;

export const hasErrors = (errors: Record<string, string | undefined>) =>
  Object.values(errors).some(Boolean);

export const rules = {
  required: (value: unknown, message = "This field is required") => {
    if (Array.isArray(value)) return value.length ? undefined : message;
    return String(value ?? "").trim() ? undefined : message;
  },

  minLength: (value: string, min: number, label = "This field") =>
    value.trim().length >= min ? undefined : `${label} must be at least ${min} characters`,

  maxLength: (value: string, max: number, label = "This field") =>
    value.trim().length <= max ? undefined : `${label} must be at most ${max} characters`,

  email: (value: string) =>
    EMAIL_REGEX.test(value.trim()) ? undefined : "Enter a valid email address",

  ethiopianPhone: (value: string) =>
    ETHIOPIAN_PHONE_REGEX.test(value.trim().replace(/\s+/g, ""))
      ? undefined
      : "Enter a valid Ethiopian phone number (e.g. +2519XXXXXXXX or 09XXXXXXXX)",

  futureDate: (value: string, message = "Date must be in the future") =>
    value && new Date(value).getTime() > Date.now() ? undefined : message,
};

/** First error of several rules for one field (rules run in order). */
export const firstError = (...results: Array<string | undefined>) =>
  results.find(Boolean);

/* ---------- Shared field sets (mirror backend validators) ---------- */

/** backend/validators/sector-validators/sectorValidator.js */
export const validateSectorFields = (v: { name: string; nameAm?: string }) => ({
  name: firstError(
    rules.required(v.name, "Sector name is required"),
    rules.minLength(v.name, 3, "Sector name"),
    rules.maxLength(v.name, 255, "Sector name"),
  ),
  nameAm: v.nameAm ? rules.maxLength(v.nameAm, 255, "Amharic name") : undefined,
});

const CATEGORY_NAME_PATTERN = /^[a-zA-Z0-9\s\-_]+$/;

/** backend/validators/compliant-validators/compliantCategoryValidator.js */
export const validateCategoryFields = (v: {
  name: string;
  description?: string;
  nameAm?: string;
  descriptionAm?: string;
}) => ({
  name: firstError(
    rules.required(v.name, "Category name is required"),
    rules.minLength(v.name, 3, "Category name"),
    rules.maxLength(v.name, 100, "Category name"),
    CATEGORY_NAME_PATTERN.test(v.name.trim())
      ? undefined
      : "Category name can only contain letters, numbers, spaces, hyphens and underscores",
  ),
  description: v.description ? rules.maxLength(v.description, 500, "Description") : undefined,
  nameAm: v.nameAm ? rules.maxLength(v.nameAm, 100, "Amharic name") : undefined,
  descriptionAm: v.descriptionAm
    ? rules.maxLength(v.descriptionAm, 500, "Amharic description")
    : undefined,
});

/* ---------- Server errors → field errors ---------- */

/**
 * Reads the `fields` map the backend sends with validation and "already exists"
 * errors ({ server_field: message }) and renames the keys to this form's fields.
 * Returns null when nothing maps, so the caller can fall back to a toast.
 *
 *   const fieldErrors = serverFieldErrors(err, { full_name: "fullName", email: "email" });
 *   if (fieldErrors) { setErrors(fieldErrors); focusFirstInvalid(); return; }
 */
export const serverFieldErrors = <K extends string>(
  error: unknown,
  fieldMap: Record<string, K>,
): FormErrors<K> | null => {
  const fields = (error as { data?: { fields?: Record<string, string> } })?.data?.fields;
  if (!fields || typeof fields !== "object") return null;

  const mapped: FormErrors<K> = {};
  for (const [serverField, message] of Object.entries(fields)) {
    const formField = fieldMap[serverField];
    if (formField && !mapped[formField]) mapped[formField] = message;
  }
  return Object.keys(mapped).length > 0 ? mapped : null;
};
