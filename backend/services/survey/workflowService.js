"use strict";

const crypto = require("crypto");
const { evalGroup } = require("./logicEngine");

const BLOCKED_HOSTS = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[::1\])/i;

const isSafeWebhookUrl = (rawUrl) => {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (BLOCKED_HOSTS.test(u.hostname)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
};

const signPayload = (secret, body) =>
  crypto.createHmac("sha256", secret).update(body).digest("hex");

const postWebhookWithRetry = async (url, payload, secret, retries = 2) => {
  if (!isSafeWebhookUrl(url)) {
    console.warn("Blocked unsafe webhook URL:", url);
    return;
  }
  const body = JSON.stringify(payload);
  const headers = {
    "Content-Type": "application/json",
    "X-Form-Event": payload.event,
    "X-Idempotency-Key": payload.eventId,
  };
  if (secret) headers["X-Webhook-Signature"] = `sha256=${signPayload(secret, body)}`;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, { method: "POST", headers, body });
      if (res.ok) return;
    } catch (err) {
      if (attempt === retries) console.error("Webhook delivery failed:", err.message);
    }
  }
};

/**
 * Fires configured workflows asynchronously so form submission is never blocked.
 */
const dispatchSurveyWorkflows = (definition, context) => {
  const workflows = Array.isArray(definition?.workflows) ? definition.workflows : [];
  if (!workflows.length) return;

  setImmediate(async () => {
    for (const wf of workflows) {
      if (wf.enabled === false) continue;
      let triggered = false;
      if (wf.trigger === "form_submitted") triggered = true;
      else if (wf.trigger === "field_condition" && wf.condition) {
        triggered = evalGroup(wf.condition, context.answers || {});
      } else if (wf.trigger === "low_satisfaction_rating") {
        const threshold = wf.threshold ?? 2;
        triggered = Object.values(context.answers || {}).some(
          (v) => Number.isInteger(v) && v <= threshold,
        );
      }

      if (!triggered) continue;
      for (const act of wf.actions || []) {
        if (act.type === "webhook" && act.url) {
          await postWebhookWithRetry(
            act.url,
            {
              eventId: crypto.randomUUID(),
              event: wf.trigger,
              surveyCode: context.surveyCode,
              roundId: context.roundId,
              submittedAt: new Date().toISOString(),
            },
            act.secret,
          );
        }
      }
    }
  });
};

module.exports = {
  isSafeWebhookUrl,
  dispatchSurveyWorkflows,
};
