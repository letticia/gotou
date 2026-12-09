import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAudience, saveAudience } from "./audience";

function stubStorage(getItem: () => string | null, setItem: () => void = () => {}) {
  vi.stubGlobal("localStorage", { getItem, setItem } as unknown as Storage);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadAudience / saveAudience", () => {
  it("is null until the user has chosen", () => {
    stubStorage(() => null);
    expect(loadAudience()).toBeNull();
  });

  it("reads the saved choice", () => {
    stubStorage(() => "priest");
    expect(loadAudience()).toBe("priest");
    stubStorage(() => "lay");
    expect(loadAudience()).toBe("lay");
  });

  it("treats unknown values and errors as not chosen", () => {
    stubStorage(() => "monk");
    expect(loadAudience()).toBeNull();
    stubStorage(() => {
      throw new Error("denied");
    });
    expect(loadAudience()).toBeNull();
  });

  it("writes the choice", () => {
    const setItem = vi.fn();
    stubStorage(() => null, setItem);
    saveAudience("priest");
    expect(setItem).toHaveBeenCalledWith("gotou:audience", "priest");
  });
});
