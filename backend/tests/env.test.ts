import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

const valid = {
  CLIENT_URL: "https://a.netlify.app/, https://b.dev",
  MONGODB_URI: "mongodb+srv://u:hunter2@c.mongodb.net/pairspace",
  CLERK_SECRET_KEY: "sk_test_abc",
};

describe("parseEnv", () => {
  it("applies defaults and normalizes origins", () => {
    const env = parseEnv({ ...valid, TURN_URL: "" });
    expect(env.CLIENT_URL).toEqual(["https://a.netlify.app", "https://b.dev"]);
    expect(env).toMatchObject({ PORT: 5001, TURN_URL: [], NODE_ENV: "development" });
  });

  it("names every missing variable at once", () => {
    expect(() => parseEnv({})).toThrow(/CLIENT_URL[\s\S]*MONGODB_URI[\s\S]*CLERK_SECRET_KEY/);
  });

  it("requires TURN credentials with a TURN url, and never prints values", () => {
    expect(() => parseEnv({ ...valid, TURN_URL: "turn:t.example:3478" })).toThrow(/TURN_USERNAME/);
    expect(() => parseEnv({ ...valid, CLERK_SECRET_KEY: "pk_live_hunter2" })).toThrow(
      /^(?![\s\S]*hunter2)/,
    );
  });
});
