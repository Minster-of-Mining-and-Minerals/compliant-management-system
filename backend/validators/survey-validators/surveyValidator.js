const Joi = require("joi");
const { toFieldErrors } = require("../fieldErrors");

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

module.exports = {
  validateCreateRound: validateBody(createRoundSchema),
  validateRoundStatus: validateBody(roundStatusSchema),
  validateCreateQrCode: validateBody(createQrCodeSchema),
  validateUpdateQrCode: validateBody(updateQrCodeSchema),
  validatePublicResponse: validateBody(publicResponseSchema),
  validateStaffResponse: validateBody(staffResponseSchema),
};
