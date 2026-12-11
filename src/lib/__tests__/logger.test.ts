import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatLogLine, logger } from "../logger.ts";

describe("formatLogLine", () => {
  it("emits a JSON line with level, msg, and time", () => {
    const line = formatLogLine(
      "error",
      "Square charge error",
      undefined,
      new Date("2026-12-11T00:00:00.000Z")
    );
    assert.deepEqual(JSON.parse(line), {
      level: "error",
      msg: "Square charge error",
      time: "2026-12-11T00:00:00.000Z",
    });
  });

  it("serializes Error instances with name, message, and stack", () => {
    const err = new TypeError("boom");
    const parsed = JSON.parse(
      formatLogLine("warn", "skipped", { error: err })
    ) as { error: { name: string; message: string; stack: string } };
    assert.equal(parsed.error.name, "TypeError");
    assert.equal(parsed.error.message, "boom");
    assert.match(parsed.error.stack, /TypeError: boom/);
  });

  it("passes plain context values through", () => {
    const parsed = JSON.parse(
      formatLogLine("info", "done", { bookingId: "b-1", attempts: 2 })
    ) as Record<string, unknown>;
    assert.equal(parsed.bookingId, "b-1");
    assert.equal(parsed.attempts, 2);
  });

  it("survives circular context", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const parsed = JSON.parse(
      formatLogLine("error", "circular", { circular })
    ) as Record<string, unknown>;
    assert.equal(parsed.msg, "circular");
    assert.equal(parsed.context, "[unserializable]");
  });
});

describe("logger", () => {
  it("writes JSON to console.error in production", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevError = console.error;
    const lines: unknown[][] = [];
    Object.assign(process.env, { NODE_ENV: "production" });
    console.error = (...args: unknown[]) => lines.push(args);
    try {
      logger.error("route failed", { error: new Error("nope") });
    } finally {
      console.error = prevError;
      Object.assign(process.env, { NODE_ENV: prevEnv });
    }
    assert.equal(lines.length, 1);
    const parsed = JSON.parse(String(lines[0][0])) as {
      level: string;
      msg: string;
      error: { message: string };
    };
    assert.equal(parsed.level, "error");
    assert.equal(parsed.msg, "route failed");
    assert.equal(parsed.error.message, "nope");
  });

  it("writes human-readable output outside production", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevWarn = console.warn;
    const lines: unknown[][] = [];
    Object.assign(process.env, { NODE_ENV: "development" });
    console.warn = (...args: unknown[]) => lines.push(args);
    try {
      logger.warn("email skipped", { error: new Error("smtp down") });
    } finally {
      console.warn = prevWarn;
      Object.assign(process.env, { NODE_ENV: prevEnv });
    }
    assert.equal(lines[0][0], "[warn] email skipped");
    const context = lines[0][1] as { error: { message: string } };
    assert.equal(context.error.message, "smtp down");
  });
});
