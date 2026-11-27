"use strict";

/**
 * Helpers for a survey version's `definition` JSON
 * (shape documented in seeders/20261124100100-seed-satisfaction-surveys.js).
 */

const SYSTEM_TIMEZONE = process.env.SYSTEM_TIMEZONE || "Africa/Addis_Ababa";

/** Minimum group size for showing scores (1 = show immediately from the first response). */
const MIN_GROUP_SIZE = 1;

/** Every question of a definition, in order. */
const allQuestions = (definition) =>
  (definition?.sections || []).flatMap((section) => section.questions || []);

/** Rating questions that count towards the satisfaction index. */
const indexQuestions = (definition) =>
  allQuestions(definition).filter((q) => q.type === "rating" && q.inIndex !== false);

/**
 * A round accepts answers only while its status is "open" and "now" is inside
 * its optional open/close dates.
 */
const isRoundOpen = (round, now = new Date()) => {
  if (!round || round.status !== "open") return false;
  if (round.opens_at && new Date(round.opens_at) > now) return false;
  if (round.closes_at && new Date(round.closes_at) <= now) return false;
  return true;
};

/**
 * Today's date (YYYY-MM-DD) in the Ministry's time zone. Responses keep only
 * this date — never a time — so they cannot be matched to logins.
 */
const localDateString = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: SYSTEM_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

/**
 * The definition as sent to a respondent: same questions, without internal
 * flags respondents do not need.
 */
const publicDefinition = (definition) => ({
  scale: definition.scale,
  sections: (definition.sections || []).map((section) => ({
    key: section.key,
    title: section.title,
    questions: (section.questions || []).map(({ inIndex, ...question }) => question),
  })),
});

module.exports = {
  MIN_GROUP_SIZE,
  allQuestions,
  indexQuestions,
  isRoundOpen,
  localDateString,
  publicDefinition,
};
