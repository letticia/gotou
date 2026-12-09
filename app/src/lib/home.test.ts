import { describe, expect, it } from "vitest";
import type { GongyoPreset } from "./gongyo";
import { DEFAULT_PRESET_ID, homeSections, resolveServicePreset, todayGohogo } from "./home";

function preset(id: string, name = id): GongyoPreset {
  return { version: 1, id, name, items: [{ unit: "koge" }] };
}

describe("homeSections", () => {
  it("puts the service first for lay people", () => {
    expect(homeSections("lay")[0]).toBe("service");
  });

  it("puts the dictionary first for priests", () => {
    expect(homeSections("priest")[0]).toBe("search");
  });

  it("shows the same things to both (nothing is hidden)", () => {
    expect([...homeSections("lay")].sort()).toEqual([...homeSections("priest")].sort());
  });
});

describe("resolveServicePreset", () => {
  const builtin = new Map([
    [DEFAULT_PRESET_ID, preset(DEFAULT_PRESET_ID, "日常勤行")],
    ["other", preset("other")],
  ]);

  it("uses the default when nothing has been chosen", () => {
    expect(resolveServicePreset(null, [], builtin)?.id).toBe(DEFAULT_PRESET_ID);
  });

  it("uses the preset used last", () => {
    expect(resolveServicePreset("other", [], builtin)?.id).toBe("other");
  });

  it("prefers the user's own preset", () => {
    const mine = preset("user-1", "お寺の差定");
    expect(resolveServicePreset("user-1", [mine], builtin)).toBe(mine);
  });

  it("falls back to the default when the last preset was deleted", () => {
    expect(resolveServicePreset("user-gone", [], builtin)?.id).toBe(DEFAULT_PRESET_ID);
  });
});

describe("todayGohogo", () => {
  it("gives the chapter with the same number as the day, for both parts", () => {
    const today = todayGohogo(new Date(2026, 11, 9));
    expect(today.map((t) => [t.hen, t.chapter.chapter])).toEqual([
      ["zenpen", 9],
      ["kohen", 9],
    ]);
  });
});
