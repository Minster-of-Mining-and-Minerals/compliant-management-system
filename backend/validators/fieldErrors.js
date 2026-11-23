/**
 * Turns a Joi validation error into { field_name: message } (first message per
 * field), so the frontend can show each server-side error under its own field.
 * Responses keep `message` (the first error) for existing callers.
 */
const toFieldErrors = (error) => {
  const fields = {};
  for (const detail of error?.details || []) {
    const key = detail.path?.length ? detail.path.join(".") : detail.context?.key || "_form";
    if (!fields[key]) fields[key] = detail.message;
  }
  return fields;
};

module.exports = { toFieldErrors };
