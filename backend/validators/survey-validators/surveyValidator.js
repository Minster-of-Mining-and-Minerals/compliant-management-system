const Joi = require("joi");
const { toFieldErrors } = require("../fieldErrors");
const { SUPPORTED_FIELD_TYPES } = require("../../services/survey/fieldRegistry");
const { detectLogicCycles } = require("../../services/survey/logicEngine");

const createRoundSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "Round name is required.",
    "string.min": "Round name must be at least 2 characters.",
  }),
  opens_at: Joi.date().iso().allow(null).optional(),
  closes_at: Joi.date().iso().allow(null).optional().when("opens_at", {
    is: Joi.date().required(),
    then: Joi.date().greater(Joi.ref("opens_at")).messages({
      "date.greater": "The closing date must be after the opening date.",
    }),
  }),
});

const roundStatusSchema = Joi.object({
  status: Joi.string().valid("open", "closed").required().messages({
    "any.only": "Status must be open or closed.",
  }),
});

const createQrCodeSchema = Joi.object({
  sector_node_id: Joi.string().guid({ version: "uuidv4" }).required().messages({
    "any.required": "Choose a department.",
    "string.guid": "Choose a department from the list.",
  }),
});

const updateQrCodeSchema = Joi.object({
  is_active: Joi.boolean().required(),
});

const publicResponseSchema = Joi.object({
  round_id: Joi.string().guid({ version: "uuidv4" }).required(),
  answers: Joi.object().required(),
  qr: Joi.string().trim().max(32).allow(null, "").optional(),
});

const staffResponseSchema = Joi.object({
  answers: Joi.object().required(),
});

const bilingualSchema = Joi.object({
  am: Joi.string().allow("").required(),
  en: Joi.string().min(1).required(),
});

const bilingualOptionalSchema = Joi.object({
  am: Joi.string().allow("").optional(),
  en: Joi.string().allow("").optional(),
}).optional().allow(null);

const questionSchema = Joi.object({
  key: Joi.string().trim().min(1).max(80).required(),
  type: Joi.string().valid(...SUPPORTED_FIELD_TYPES).required(),
  required: Joi.boolean().default(false),
  label: bilingualOptionalSchema,
  description: bilingualOptionalSchema,
  placeholder: bilingualOptionalSchema,
  helpText: bilingualOptionalSchema,
  short: bilingualOptionalSchema,
  inIndex: Joi.boolean().optional(),
  defaultValue: Joi.any().optional(),
  readOnly: Joi.boolean().optional(),
  disabled: Joi.boolean().optional(),
  hidden: Joi.boolean().optional(),
  width: Joi.string().valid("25", "33", "50", "66", "75", "100").optional(),
  cssClass: Joi.string().max(120).allow("").optional(),
  includeInAnalytics: Joi.boolean().optional(),
  includeInExport: Joi.boolean().optional(),
  sensitive: Joi.boolean().optional(),
  maxLength: Joi.number().integer().min(1).max(10000).optional(),
  maxStars: Joi.number().integer().min(3).max(10).optional(),
  allowNotUsed: Joi.boolean().optional(),
  variant: Joi.string().valid("info", "warning", "success").optional(),
  minRecords: Joi.number().integer().min(0).optional(),
  maxRecords: Joi.number().integer().min(1).optional(),
  defaultRecords: Joi.number().integer().min(0).optional(),
  dataSource: Joi.object().unknown(true).optional().allow(null),
  calculation: Joi.object().unknown(true).optional().allow(null),
  children: Joi.array().items(Joi.object().unknown(true)).optional(),
  validation: Joi.object().unknown(true).optional(),
  validationMessages: Joi.object().unknown(true).optional(),
  options: Joi.array().items(Joi.object({
    value: Joi.string().trim().min(1).max(80).required(),
    label: bilingualSchema.required(),
  })).optional(),
  items: Joi.array().items(Joi.object({
    key: Joi.string().trim().min(1).max(80).required(),
    label: bilingualSchema.required(),
  })).optional(),
  rows: Joi.array().items(Joi.object({
    key: Joi.string().trim().min(1).max(80).required(),
    label: bilingualSchema.required(),
  })).optional(),
  columns: Joi.array().items(Joi.object({
    value: Joi.string().trim().min(1).max(80).required(),
    label: bilingualSchema.required(),
  })).optional(),
}).custom((value, helpers) => {
  if (value.type !== "divider" && (!value.label || !String(value.label.en || "").trim())) {
    return helpers.message("Every field except dividers must have an English label.");
  }
  if (["single_choice", "multiple_choice", "dropdown", "searchable_dropdown", "multi_select", "ranking"].includes(value.type)) {
    if (!value.options || value.options.length < 2) {
      return helpers.message("Choice/selection fields need at least 2 options.");
    }
  }
  if (value.type === "department_rating" && (!value.items || value.items.length < 1)) {
    return helpers.message("Department rating needs at least 1 item.");
  }
  if (value.type === "matrix" && ((!value.rows || value.rows.length < 1) || (!value.columns || value.columns.length < 1))) {
    return helpers.message("Matrix fields need at least 1 row and 1 column.");
  }
  return value;
});

const sectionSchema = Joi.object({
  key: Joi.string().trim().min(1).max(80).required(),
  title: bilingualSchema.required(),
  description: bilingualOptionalSchema,
  columns: Joi.number().integer().min(1).max(4).optional(),
  questions: Joi.array().items(questionSchema).min(1).required(),
});

const updateDefinitionSchema = Joi.object({
  definition: Joi.object({
    schemaVersion: Joi.number().integer().min(1).optional(),
    scale: Joi.object({
      min: Joi.number().integer().required(),
      max: Joi.number().integer().greater(Joi.ref("min")).required(),
      labels: Joi.object().pattern(Joi.string(), bilingualSchema).required(),
      satisfiedFrom: Joi.number().integer().optional(),
    }).required(),
    overallKey: Joi.string().allow(null).optional(),
    appearance: Joi.object().unknown(true).optional(),
    settings: Joi.object().unknown(true).optional(),
    logicRules: Joi.array().items(Joi.object().unknown(true)).optional(),
    crossFieldRules: Joi.array().items(Joi.object().unknown(true)).optional(),
    sections: Joi.array().items(sectionSchema).min(1).required(),
  }).required().custom((def, helpers) => {
    if (Array.isArray(def.logicRules)) {
      const { hasCycle, cycle } = detectLogicCycles(def.logicRules);
      if (hasCycle) {
        return helpers.message(`Circular dependency detected in conditional logic: ${cycle.join(" -> ")}`);
      }
    }
    return def;
  }),
});

const validateBody = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    return res.status(400).json({
      success: false,
      message: error.details[0].message,
      fields: toFieldErrors(error),
    });
  }
  req.body = value;
  next();
};

const createSurveySchema = Joi.object({
  code: Joi.string().trim().lowercase().pattern(/^[a-z0-9_-]{2,60}$/).required().messages({
    "string.pattern.base": "Code must be 2–60 lowercase letters, numbers, hyphens, or underscores.",
  }),
  audience: Joi.string().valid("internal", "external").required(),
  title: Joi.string().trim().min(2).max(255).required(),
  title_am: Joi.string().trim().max(255).allow("", null).optional(),
  description: Joi.string().trim().allow("", null).optional(),
  description_am: Joi.string().trim().allow("", null).optional(),
  definition: updateDefinitionSchema.extract("definition").optional(),
});

const updateSurveySchema = Joi.object({
  title: Joi.string().trim().min(2).max(255).optional(),
  title_am: Joi.string().trim().max(255).allow("", null).optional(),
  description: Joi.string().trim().allow("", null).optional(),
  description_am: Joi.string().trim().allow("", null).optional(),
  audience: Joi.string().valid("internal", "external").optional(),
});

const startCollectingSchema = Joi.object({
  roundId: Joi.string().guid({ version: "uuidv4" }).optional(),
  name: Joi.string().trim().min(2).max(100).optional(),
  opens_at: Joi.date().iso().allow(null).optional(),
  closes_at: Joi.date().iso().allow(null).optional(),
});

module.exports = {
  validateCreateSurvey: validateBody(createSurveySchema),
  validateUpdateSurvey: validateBody(updateSurveySchema),
  validateStartCollecting: validateBody(startCollectingSchema),
  validateCreateRound: validateBody(createRoundSchema),
  validateRoundStatus: validateBody(roundStatusSchema),
  validateCreateQrCode: validateBody(createQrCodeSchema),
  validateUpdateQrCode: validateBody(updateQrCodeSchema),
  validatePublicResponse: validateBody(publicResponseSchema),
  validateStaffResponse: validateBody(staffResponseSchema),
  validateUpdateDefinition: validateBody(updateDefinitionSchema),
};
