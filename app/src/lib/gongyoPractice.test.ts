import { describe, expect, it } from "vitest";
import { buildHeadwordIndex, findGlossSpans } from "./glossLinks";
import type { GongyoPreset, GongyoUnit } from "./gongyo";
import { loadGongyoPresets, loadGongyoUnits } from "./gongyo";
import { GOHOGO_DAILY_UNIT_ID, withDailyGohogo } from "./gohogo";
import { buildPracticeSections, textToGlossTokens } from "./gongyoPractice";

const units = new Map<string, GongyoUnit>([
  [
    "ge",
    {
      id: "ge",
      title: "偈",
      reading: "げ",
      body: [
        { text: "願我身浄如香炉", ruby: "がんがしんじょうにょこうろ" },
        { text: "願我心如智慧火", ruby: "がんがしんにょちえか" },
      ],
    },
  ],
  ["nen", { id: "nen", title: "十念", reading: "じゅうねん", body: [{ text: "南無阿弥陀仏" }] }],
]);

const preset: GongyoPreset = {
  version: 1,
  id: "p",
  name: "稽古用",
  items: [
    { unit: "ge" },
    { unit: "nen", counter: 10 },
    { unit: "ge", enabled: false },
    { unit: "missing" },
    { unit: "ge" },
  ],
};

describe("buildPracticeSections", () => {
  const sections = buildPracticeSections(preset, units);

  it("lists the units in the order of the service", () => {
    expect(sections.map((s) => s.title)).toEqual(["偈", "十念", "偈"]);
  });

  it("skips disabled items and units it cannot resolve", () => {
    expect(sections.map((s) => s.itemIndex)).toEqual([0, 1, 4]);
  });

  it("keeps the text and the reading of each line", () => {
    expect(sections[0].lines[1]).toEqual({ text: "願我心如智慧火", ruby: "がんがしんにょちえか" });
  });

  it("carries the counter", () => {
    expect(sections[1].counter).toBe(10);
    expect(sections[0].counter).toBeUndefined();
  });

  it("covers every item of every built-in preset", () => {
    const allUnits = withDailyGohogo(loadGongyoUnits(), new Date(2026, 11, 9), "zenpen");
    for (const builtin of loadGongyoPresets().values()) {
      const enabled = builtin.items.filter((item) => item.enabled !== false);
      expect(buildPracticeSections(builtin, allUnits)).toHaveLength(enabled.length);
    }
  });

  it("includes the gohogo of the day", () => {
    const allUnits = withDailyGohogo(loadGongyoUnits(), new Date(2026, 11, 9), "zenpen");
    const withGohogo: GongyoPreset = { ...preset, items: [{ unit: GOHOGO_DAILY_UNIT_ID }] };
    const [section] = buildPracticeSections(withGohogo, allUnits);
    expect(section.lines.length).toBeGreaterThan(0);
    expect(section.lines[0].ruby).toBeTruthy();
  });
});

describe("textToGlossTokens", () => {
  // 見出しは自作のもの(実際の辞書データは使わない)
  const index = buildHeadwordIndex([
    { id: 1, title: "智慧", reading: "ちえ" },
    { id: 2, title: "香炉", reading: "こうろ" },
    { id: 3, title: "阿弥陀", reading: "あみだ" },
    { id: 4, title: "南無阿弥陀仏", reading: "なむあみだぶつ" },
  ]);

  function words(text: string) {
    const tokens = textToGlossTokens(text);
    return findGlossSpans(tokens, index).map((s) =>
      tokens.slice(s.start, s.end).map((t) => t[0]).join(""),
    );
  }

  it("makes one token per character", () => {
    expect(textToGlossTokens("願我")).toEqual([["願"], ["我"]]);
  });

  it("lets a headword match anywhere in an unbroken line", () => {
    expect(words("願我心如智慧火")).toEqual(["智慧"]);
    expect(words("願我身浄如香炉")).toEqual(["香炉"]);
  });

  it("still prefers the longest headword", () => {
    expect(words("南無阿弥陀仏")).toEqual(["南無阿弥陀仏"]);
  });
});
