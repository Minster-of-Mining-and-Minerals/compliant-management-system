"use strict";

const { validate: isUuid } = require("uuid");

const NOT_USED = "not_used";

const isEmpty = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" && v.trim() === "") ||
  (Array.isArray(v) && v.length === 0);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s\-().]{7,20}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;

const isValidUrl = (val) => {
  try {
    const u = new URL(val);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
};

const msg = (q, key, fallback) => q.validationMessages?.[key]?.en || fallback;

/** Validates common text length / regex rules. */
const validateTextRules = (q, textValue) => {
  const v = q.validation || {};
  const minLen = v.minLength;
  const maxLen = v.maxLength ?? q.maxLength ?? 2000;
  if (minLen && textValue.length < minLen) {
    return msg(q, "minLength", `Answer must be at least ${minLen} characters.`);
  }
  if (textValue.length > maxLen) {
    return msg(q, "maxLength", `Answer must be at most ${maxLen} characters.`);
  }
  if (v.pattern) {
    try {
      const re = new RegExp(v.pattern);
      if (!re.test(textValue)) {
        return msg(q, "pattern", "Answer does not match the required format.");
      }
    } catch {
      // Ignore invalid regex patterns saved by legacy definitions
    }
  }
  return null;
};

/** Validates numeric value against min/max/integerOnly/decimals. */
const validateNumberRules = (q, raw, { integerOnly = false } = {}) => {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (typeof raw === "boolean" || raw === "" || Number.isNaN(num) || !Number.isFinite(num)) {
    return msg(q, "type", "Enter a valid number.");
  }
  const v = q.validation || {};
  if ((integerOnly || v.integerOnly) && !Number.isInteger(num)) {
    return msg(q, "integerOnly", "Enter a whole number.");
  }
  if (v.min !== undefined && num < v.min) {
    return msg(q, "min", `Value must be at least ${v.min}.`);
  }
  if (v.max !== undefined && num > v.max) {
    return msg(q, "max", `Value must be at most ${v.max}.`);
  }
  if (v.decimals !== undefined && Number.isInteger(v.decimals)) {
    const parts = String(num).split(".");
    if (parts[1] && parts[1].length > v.decimals) {
      return msg(q, "decimals", `Maximum ${v.decimals} decimal places allowed.`);
    }
  }
  return null;
};

/** Validates date string against minDate/maxDate/futureOnly/pastOnly. */
const validateDateRules = (q, dateStr) => {
  const v = q.validation || {};
  const today = new Date().toISOString().slice(0, 10);
  const cmp = dateStr.slice(0, 10);
  if (v.minDate && cmp < v.minDate) {
    return msg(q, "minDate", `Date must be on or after ${v.minDate}.`);
  }
  if (v.maxDate && cmp > v.maxDate) {
    return msg(q, "maxDate", `Date must be on or before ${v.maxDate}.`);
  }
  if (v.futureOnly && cmp <= today) {
    return msg(q, "futureOnly", "Date must be in the future.");
  }
  if (v.pastOnly && cmp >= today) {
    return msg(q, "pastOnly", "Date must be in the past.");
  }
  return null;
};

const serializeChoiceOrText = (key, str) =>
  str.length <= 60
    ? { question_key: key, value_choice: str }
    : { question_key: key, value_text: str };

/**
 * Central Field Registry (backend).
 * Each entry defines validation and serialization into survey_answers rows.
 */
const FIELD_REGISTRY = {
  /* ---------------- Existing / Legacy Survey Types ---------------- */
  single_choice: {
    type: "single_choice",
    category: "selection",
    validate(q, value) {
      const allowed = (q.options || []).map((o) => o.value);
      if (typeof value !== "string" || !allowed.includes(value)) {
        return msg(q, "choose", "Choose one of the listed options.");
      }
      return null;
    },
    serialize(q, value) {
      return [serializeChoiceOrText(q.key, value)];
    },
  },

  rating: {
    type: "rating",
    category: "survey",
    validate(q, value, definition) {
      const min = definition.scale?.min ?? 1;
      const max = definition.scale?.max ?? 5;
      if (!Number.isInteger(value) || value < min || value > max) {
        return msg(q, "rating", `Choose a rating from ${min} to ${max}.`);
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_number: value }];
    },
  },

  department_picker: {
    type: "department_picker",
    category: "survey",
    validate(q, value) {
      if (typeof value !== "string" || !isUuid(value)) {
        return msg(q, "department", "Choose a department from the list.");
      }
      return null;
    },
    serialize() {
      return [];
    },
  },

  department_rating: {
    type: "department_rating",
    category: "survey",
    validate(q, value, definition) {
      const min = definition.scale?.min ?? 1;
      const max = definition.scale?.max ?? 5;
      if (typeof value !== "object" || Array.isArray(value)) {
        return msg(q, "rating", "Rate each department from the list.");
      }
      const items = new Map((q.items || []).map((item) => [item.key, item]));
      let count = 0;
      for (const [itemKey, itemValue] of Object.entries(value)) {
        if (!items.has(itemKey)) {
          return `Each department needs a rating from ${min} to ${max}${q.allowNotUsed ? ' or "not used"' : ""}.`;
        }
        if (isEmpty(itemValue)) continue;
        if (itemValue === NOT_USED && q.allowNotUsed) {
          count += 1;
        } else if (Number.isInteger(itemValue) && itemValue >= min && itemValue <= max) {
          count += 1;
        } else {
          return `Each department needs a rating from ${min} to ${max}${q.allowNotUsed ? ' or "not used"' : ""}.`;
        }
      }
      if (q.required && count === 0) {
        return msg(q, "required", "This question is required.");
      }
      return null;
    },
    serialize(q, value) {
      const rows = [];
      for (const [itemKey, itemValue] of Object.entries(value || {})) {
        if (isEmpty(itemValue)) continue;
        if (itemValue === NOT_USED && q.allowNotUsed) {
          rows.push({ question_key: q.key, item_key: itemKey, value_choice: NOT_USED });
        } else {
          rows.push({ question_key: q.key, item_key: itemKey, value_number: itemValue });
        }
      }
      return rows;
    },
  },

  text: {
    type: "text",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "string") return msg(q, "type", "Answer must be text.");
      return validateTextRules(q, value.trim());
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value.trim() }];
    },
  },

  /* ---------------- Basic Fields ---------------- */
  short_text: {
    type: "short_text",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "string") return msg(q, "type", "Answer must be text.");
      return validateTextRules(q, value.trim());
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value.trim() }];
    },
  },

  long_text: {
    type: "long_text",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "string") return msg(q, "type", "Answer must be text.");
      return validateTextRules(q, value.trim());
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value.trim() }];
    },
  },

  number: {
    type: "number",
    category: "basic",
    validate(q, value) {
      return validateNumberRules(q, value, { integerOnly: true });
    },
    serialize(q, value) {
      const num = Number(value);
      return Number.isInteger(num)
        ? [{ question_key: q.key, value_number: num }]
        : [{ question_key: q.key, value_text: String(num) }];
    },
  },

  decimal: {
    type: "decimal",
    category: "basic",
    validate(q, value) {
      return validateNumberRules(q, value, { integerOnly: false });
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: String(Number(value)) }];
    },
  },

  email: {
    type: "email",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "string" || !EMAIL_RE.test(value.trim())) {
        return msg(q, "email", "Enter a valid email address.");
      }
      return validateTextRules(q, value.trim());
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value.trim().toLowerCase() }];
    },
  },

  phone: {
    type: "phone",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "string" || !PHONE_RE.test(value.trim())) {
        return msg(q, "phone", "Enter a valid phone number.");
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value.trim() }];
    },
  },

  url: {
    type: "url",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "string" || !isValidUrl(value.trim())) {
        return msg(q, "url", "Enter a valid URL starting with http:// or https://.");
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value.trim() }];
    },
  },

  password: {
    type: "password",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "string") return msg(q, "type", "Enter a valid value.");
      return validateTextRules(q, value);
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value }];
    },
  },

  yes_no: {
    type: "yes_no",
    category: "basic",
    validate(q, value) {
      if (value !== "yes" && value !== "no" && typeof value !== "boolean") {
        return msg(q, "choose", "Select Yes or No.");
      }
      return null;
    },
    serialize(q, value) {
      const normalized = typeof value === "boolean" ? (value ? "yes" : "no") : value;
      return [{ question_key: q.key, value_choice: normalized }];
    },
  },

  checkbox: {
    type: "checkbox",
    category: "basic",
    validate(q, value) {
      if (typeof value !== "boolean") return msg(q, "type", "Invalid checkbox value.");
      if (q.required && value !== true) return msg(q, "required", "This checkbox must be checked.");
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_choice: value ? "true" : "false" }];
    },
  },

  /* ---------------- Selection Fields ---------------- */
  dropdown: {
    type: "dropdown",
    category: "selection",
    validate(q, value) {
      const allowed = (q.options || []).map((o) => o.value);
      if (typeof value !== "string" || (allowed.length > 0 && !allowed.includes(value))) {
        return msg(q, "choose", "Choose one of the listed options.");
      }
      return null;
    },
    serialize(q, value) {
      return [serializeChoiceOrText(q.key, value)];
    },
  },

  searchable_dropdown: {
    type: "searchable_dropdown",
    category: "selection",
    validate(q, value) {
      const allowed = (q.options || []).map((o) => o.value);
      if (typeof value !== "string" || (allowed.length > 0 && !allowed.includes(value))) {
        return msg(q, "choose", "Choose one of the listed options.");
      }
      return null;
    },
    serialize(q, value) {
      return [serializeChoiceOrText(q.key, value)];
    },
  },

  multiple_choice: {
    type: "multiple_choice",
    category: "selection",
    validate(q, value) {
      if (!Array.isArray(value)) return msg(q, "choose", "Select one or more options.");
      const allowed = new Set((q.options || []).map((o) => o.value));
      if (allowed.size > 0 && value.some((v) => typeof v !== "string" || !allowed.has(v))) {
        return msg(q, "choose", "One or more selected options are invalid.");
      }
      const v = q.validation || {};
      if (v.minSelected && value.length < v.minSelected) {
        return msg(q, "minSelected", `Select at least ${v.minSelected} options.`);
      }
      if (v.maxSelected && value.length > v.maxSelected) {
        return msg(q, "maxSelected", `Select at most ${v.maxSelected} options.`);
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: JSON.stringify(value) }];
    },
  },

  multi_select: {
    type: "multi_select",
    category: "selection",
    validate(q, value) {
      return FIELD_REGISTRY.multiple_choice.validate(q, value);
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: JSON.stringify(value) }];
    },
  },

  /* ---------------- Date & Time Fields ---------------- */
  date: {
    type: "date",
    category: "datetime",
    validate(q, value) {
      if (typeof value !== "string" || !DATE_RE.test(value)) {
        return msg(q, "date", "Enter a valid date (YYYY-MM-DD).");
      }
      return validateDateRules(q, value);
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value }];
    },
  },

  time: {
    type: "time",
    category: "datetime",
    validate(q, value) {
      if (typeof value !== "string" || !TIME_RE.test(value)) {
        return msg(q, "time", "Enter a valid time (HH:MM).");
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value }];
    },
  },

  datetime: {
    type: "datetime",
    category: "datetime",
    validate(q, value) {
      if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
        return msg(q, "datetime", "Enter a valid date and time.");
      }
      return validateDateRules(q, value);
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value }];
    },
  },

  date_range: {
    type: "date_range",
    category: "datetime",
    validate(q, value) {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return msg(q, "dateRange", "Select a start and end date.");
      }
      const { start, end } = value;
      if (!start || !end || !DATE_RE.test(start) || !DATE_RE.test(end)) {
        return msg(q, "dateRange", "Select both a valid start and end date.");
      }
      if (end < start) {
        return msg(q, "dateRange", "End date must be on or after start date.");
      }
      return validateDateRules(q, start) || validateDateRules(q, end);
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: JSON.stringify({ start: value.start, end: value.end }) }];
    },
  },

  /* ---------------- Survey & Assessment Fields ---------------- */
  star_rating: {
    type: "star_rating",
    category: "survey",
    validate(q, value, definition) {
      const min = 1;
      const max = q.maxStars ?? definition.scale?.max ?? 5;
      if (!Number.isInteger(value) || value < min || value > max) {
        return msg(q, "rating", `Choose a rating from ${min} to ${max}.`);
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_number: value }];
    },
  },

  likert: {
    type: "likert",
    category: "survey",
    validate(q, value, definition) {
      return FIELD_REGISTRY.rating.validate(q, value, definition);
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_number: value }];
    },
  },

  matrix: {
    type: "matrix",
    category: "survey",
    validate(q, value) {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return msg(q, "matrix", "Complete the matrix selections.");
      }
      const rows = new Map((q.rows || []).map((r) => [r.key, r]));
      const cols = new Set((q.columns || []).map((c) => c.value));
      for (const [rk, cv] of Object.entries(value)) {
        if (!rows.has(rk) || !cols.has(cv)) {
          return msg(q, "matrix", "Invalid matrix selection.");
        }
      }
      if (q.required && Object.keys(value).length < rows.size) {
        return msg(q, "required", "Please answer every row.");
      }
      return null;
    },
    serialize(q, value) {
      return Object.entries(value || {}).map(([rowKey, colValue]) => ({
        question_key: q.key,
        item_key: rowKey,
        ...(String(colValue).length <= 60 ? { value_choice: String(colValue) } : { value_text: String(colValue) }),
      }));
    },
  },

  ranking: {
    type: "ranking",
    category: "survey",
    validate(q, value) {
      if (!Array.isArray(value)) return msg(q, "ranking", "Rank the listed items.");
      const allowed = new Set((q.options || []).map((o) => o.value));
      if (value.some((v) => !allowed.has(v)) || new Set(value).size !== value.length) {
        return msg(q, "ranking", "Invalid ranking order.");
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: JSON.stringify(value) }];
    },
  },

  /* ---------------- Display Components (no response stored) ---------------- */
  heading: { type: "heading", category: "display", isDisplayOnly: true },
  paragraph: { type: "paragraph", category: "display", isDisplayOnly: true },
  divider: { type: "divider", category: "display", isDisplayOnly: true },
  info_banner: { type: "info_banner", category: "display", isDisplayOnly: true },

  /* ---------------- Phase 2 Advanced Fields ---------------- */
  dependent_dropdown: {
    type: "dependent_dropdown",
    category: "selection",
    validate(q, value) {
      if (typeof value !== "string" || !value.trim()) {
        return msg(q, "choose", "Choose one of the listed options.");
      }
      const allowed = (q.options || []).map((o) => o.value);
      if (allowed.length > 0 && !allowed.includes(value)) {
        return msg(q, "choose", "Choose one of the listed options.");
      }
      return null;
    },
    serialize(q, value) {
      return [serializeChoiceOrText(q.key, value)];
    },
  },

  calculated: {
    type: "calculated",
    category: "advanced",
    validate() {
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: String(value ?? "") }];
    },
  },

  hidden: {
    type: "hidden",
    category: "advanced",
    validate() {
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: String(value ?? "") }];
    },
  },

  readonly: {
    type: "readonly",
    category: "advanced",
    validate() {
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: String(value ?? "") }];
    },
  },

  repeater: {
    type: "repeater",
    category: "advanced",
    validate(q, value, definition) {
      if (!Array.isArray(value)) return msg(q, "type", "Records must be a list.");
      if (q.minRecords !== undefined && value.length < q.minRecords) {
        return msg(q, "minRecords", `Add at least ${q.minRecords} record(s).`);
      }
      if (q.maxRecords !== undefined && value.length > q.maxRecords) {
        return msg(q, "maxRecords", `At most ${q.maxRecords} record(s) allowed.`);
      }
      const children = q.children || [];
      for (let i = 0; i < value.length; i += 1) {
        const rec = value[i];
        if (!rec || typeof rec !== "object" || Array.isArray(rec)) {
          return `Record #${i + 1} is invalid.`;
        }
        for (const child of children) {
          const handler = FIELD_REGISTRY[child.type];
          if (!handler || handler.isDisplayOnly) continue;
          const cVal = rec[child.key];
          if (isEmpty(cVal)) {
            if (child.required) {
              return `Record #${i + 1}: ${child.label?.en || child.key} is required.`;
            }
            continue;
          }
          const err = handler.validate(child, cVal, definition);
          if (err) return `Record #${i + 1}: ${err}`;
        }
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: JSON.stringify(value) }];
    },
  },

  file_upload: {
    type: "file_upload",
    category: "advanced",
    validate(q, value) {
      const files = Array.isArray(value) ? value : [value];
      const v = q.validation || {};
      if (v.minFiles && files.length < v.minFiles) {
        return msg(q, "minFiles", `Upload at least ${v.minFiles} file(s).`);
      }
      if (v.maxFiles && files.length > v.maxFiles) {
        return msg(q, "maxFiles", `Upload at most ${v.maxFiles} file(s).`);
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: typeof value === "string" ? value : JSON.stringify(value) }];
    },
  },

  image_upload: {
    type: "image_upload",
    category: "advanced",
    validate(q, value) {
      return FIELD_REGISTRY.file_upload.validate(q, value);
    },
    serialize(q, value) {
      return FIELD_REGISTRY.file_upload.serialize(q, value);
    },
  },

  signature: {
    type: "signature",
    category: "advanced",
    validate(q, value) {
      if (typeof value !== "string" || !value.startsWith("data:image/")) {
        return msg(q, "signature", "Provide a valid signature.");
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: value }];
    },
  },

  gps: {
    type: "gps",
    category: "advanced",
    validate(q, value) {
      if (!value || typeof value !== "object" || typeof value.lat !== "number" || typeof value.lng !== "number") {
        return msg(q, "gps", "Capture valid GPS coordinates.");
      }
      if (value.lat < -90 || value.lat > 90 || value.lng < -180 || value.lng > 180) {
        return msg(q, "gps", "GPS coordinates are out of bounds.");
      }
      return null;
    },
    serialize(q, value) {
      return [{ question_key: q.key, value_text: JSON.stringify({ lat: value.lat, lng: value.lng }) }];
    },
  },
};

const SUPPORTED_FIELD_TYPES = Object.keys(FIELD_REGISTRY);

module.exports = {
  FIELD_REGISTRY,
  SUPPORTED_FIELD_TYPES,
  NOT_USED,
  isEmpty,
};
