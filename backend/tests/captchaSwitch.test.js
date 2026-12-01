"use strict";

// CAPTCHA_ENABLED switch: off lets public forms through (rate limits still
// apply), on keeps rejecting missing or forged tokens. Only "false" turns it off.

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");

process.env.ALTCHA_HMAC_KEY = process.env.ALTCHA_HMAC_KEY || "test-key-".padEnd(40, "x");
const { requireCaptcha, getCaptchaConfig, isCaptchaEnabled } = require("../middlewares/captchaMiddleware");

const original = process.env.CAPTCHA_ENABLED;
afterEach(() => {
  if (original === undefined) delete process.env.CAPTCHA_ENABLED;
  else process.env.CAPTCHA_ENABLED = original;
});

const fakeRes = () => {
  const res = { statusCode: 200, body: undefined, headers: {} };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  return res;
};

const run = async (body) => {
  const req = { body };
  const res = fakeRes();
  let passed = false;
  await requireCaptcha(req, res, () => { passed = true; });
  return { req, res, passed };
};

describe("CAPTCHA_ENABLED switch", () => {
  it("is on when unset, and for anything other than the word false", () => {
    delete process.env.CAPTCHA_ENABLED;
    assert.equal(isCaptchaEnabled(), true);
    for (const value of ["true", "0", "no", "off", "", "flase"]) {
      process.env.CAPTCHA_ENABLED = value;
      assert.equal(isCaptchaEnabled(), true, `"${value}" must keep it on`);
    }
    for (const value of ["false", "FALSE", " False "]) {
      process.env.CAPTCHA_ENABLED = value;
      assert.equal(isCaptchaEnabled(), false, `"${value}" turns it off`);
    }
  });

  it("when on, rejects a form without a token or with a forged one", async () => {
    delete process.env.CAPTCHA_ENABLED;
    for (const altcha of [undefined, "disabled", Buffer.from('{"challenge":{},"solution":{}}').toString("base64")]) {
      const { res, passed } = await run({ name: "x", altcha });
      assert.equal(passed, false);
      assert.equal(res.statusCode, 400);
      assert.equal(res.body.code, "CAPTCHA_FAILED");
    }
  });

  it("when off, lets the form through and still removes the token field", async () => {
    process.env.CAPTCHA_ENABLED = "false";
    const { req, passed, res } = await run({ name: "x", altcha: "disabled" });
    assert.equal(passed, true);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(req.body, { name: "x" });
  });

  it("tells the page whether to show the check", () => {
    delete process.env.CAPTCHA_ENABLED;
    let res = fakeRes();
    getCaptchaConfig({}, res);
    assert.deepEqual(res.body, { enabled: true });
    assert.equal(res.headers["Cache-Control"], "no-store");

    process.env.CAPTCHA_ENABLED = "false";
    res = fakeRes();
    getCaptchaConfig({}, res);
    assert.deepEqual(res.body, { enabled: false });
  });
});
