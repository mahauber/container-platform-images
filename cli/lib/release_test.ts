import { describe, expect, test } from "bun:test";
import { fingerprint, nextTag } from "./release.ts";

describe("nextTag", () => {
  test("counts up within a day", () => {
    expect(nextTag("3.24", "2026-12-26", [])).toBe("3.24-20261226.1");
    expect(nextTag("3.24", "2026-12-26", ["3.24", "3.24-20261225.4", "3.24-20261226.9", "3.24-20261226.10"])).toBe(
      "3.24-20261226.11",
    );
  });
});

describe("fingerprint", () => {
  test("ignores the order of packages", () => {
    expect(fingerprint("d", "p", ["a@1", "b@1"])).toBe(fingerprint("d", "p", ["b@1", "a@1"]));
  });

  test("changes with a package version and with the parent", () => {
    const before = fingerprint("d", "p", ["a@1"]);
    expect(fingerprint("d", "p", ["a@2"])).not.toBe(before);
    expect(fingerprint("d", "q", ["a@1"])).not.toBe(before);
  });
});
