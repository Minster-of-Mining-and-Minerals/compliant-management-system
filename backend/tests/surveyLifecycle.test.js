"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { isRoundOpen } = require("../services/survey/surveyDefinition");

describe("Survey Lifecycle & Scheduled Availability", () => {
  it("enforces status, opens_at, and closes_at windows", () => {
    const now = new Date("2026-11-27T12:00:00Z");

    assert.equal(isRoundOpen({ status: "draft" }, now), false);
    assert.equal(isRoundOpen({ status: "closed" }, now), false);
    assert.equal(isRoundOpen({ status: "open" }, now), true);

    // Scheduled in the future -> not open yet
    assert.equal(
      isRoundOpen({ status: "open", opens_at: "2026-12-01T00:00:00Z" }, now),
      false,
    );

    // Past close date -> no longer open
    assert.equal(
      isRoundOpen({ status: "open", closes_at: "2026-11-26T23:59:59Z" }, now),
      false,
    );

    // Within open/close window -> open
    assert.equal(
      isRoundOpen(
        { status: "open", opens_at: "2026-11-01T00:00:00Z", closes_at: "2026-12-01T00:00:00Z" },
        now,
      ),
      true,
    );
  });
});
