// Storage unit: exact key names and value formats (live user data depends on
// them), the best-score guard, and failure handling at read and at write.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getBest,
  getInputMode,
  setBestIfHigher,
  setInputMode,
} from "../src/storage";

const BEST_KEY = "snota-snake-best";
const INPUT_MODE_KEY = "snota-snake-input-mode";

type Failure = { unavailable?: boolean; read?: boolean; write?: boolean };

let data: Map<string, string>;
const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

/** Installs a Map-backed `localStorage` on globalThis that can be made to fail. */
function installStorage(failure: Failure = {}) {
  const storage = {
    getItem(key: string) {
      if (failure.read) throw new Error("SecurityError");
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (failure.write) throw new Error("QuotaExceededError");
      data.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      if (failure.unavailable) throw new Error("SecurityError");
      return storage;
    },
  });
}

beforeEach(() => {
  data = new Map();
  installStorage();
});

afterEach(() => {
  if (original) Object.defineProperty(globalThis, "localStorage", original);
  else Reflect.deleteProperty(globalThis, "localStorage");
});

describe("best score", () => {
  it("is 0 when nothing is stored", () => {
    expect(getBest()).toBe(0);
  });

  it(`reads ${BEST_KEY} as a decimal number`, () => {
    data.set(BEST_KEY, "40");
    expect(getBest()).toBe(40);
  });

  it("a non-numeric stored value reads as NaN", () => {
    data.set(BEST_KEY, "abc");
    expect(getBest()).toBeNaN();
  });

  it(`a single-player score beating the best is stored under ${BEST_KEY} as a decimal string`, () => {
    expect(setBestIfHigher(30, { mode: "one", best: 20 })).toBe(30);
    expect([...data]).toEqual([[BEST_KEY, "30"]]);
  });

  it("a single-player score equal to or below the best is not stored", () => {
    data.set(BEST_KEY, "20");
    expect(setBestIfHigher(20, { mode: "one", best: 20 })).toBe(20);
    expect(setBestIfHigher(10, { mode: "one", best: 20 })).toBe(20);
    expect(data.get(BEST_KEY)).toBe("20");
  });

  it("two-player can't change the best, however high the score", () => {
    expect(setBestIfHigher(500, { mode: "two", best: 0 })).toBe(0);
    expect(data.has(BEST_KEY)).toBe(false);
    data.set(BEST_KEY, "5");
    expect(setBestIfHigher(500, { mode: "two", best: 5 })).toBe(5);
    expect(data.get(BEST_KEY)).toBe("5");
  });

  it("a NaN best is never overwritten", () => {
    data.set(BEST_KEY, "abc");
    expect(setBestIfHigher(10, { mode: "one", best: getBest() })).toBeNaN();
    expect(data.get(BEST_KEY)).toBe("abc");
  });
});

describe("input mode", () => {
  it("is null when nothing is stored", () => {
    expect(getInputMode()).toBeNull();
  });

  it.each(["touch", "keyboard"] as const)(
    `stores and reads "%s" under ${INPUT_MODE_KEY}`,
    (mode) => {
      setInputMode(mode);
      expect([...data]).toEqual([[INPUT_MODE_KEY, mode]]);
      expect(getInputMode()).toBe(mode);
    },
  );

  it("an unknown stored value reads as null", () => {
    data.set(INPUT_MODE_KEY, "gamepad");
    expect(getInputMode()).toBeNull();
  });
});

describe("failure at read: behaves as though nothing is stored", () => {
  for (const [name, failure] of [
    ["localStorage access throws", { unavailable: true }],
    ["getItem throws", { read: true }],
  ] as const) {
    it(name, () => {
      data.set(BEST_KEY, "40");
      data.set(INPUT_MODE_KEY, "keyboard");
      installStorage(failure);
      expect(getBest()).toBe(0);
      expect(getInputMode()).toBeNull();
    });
  }
});

describe("failure at write: skipped, no throw", () => {
  for (const [name, failure] of [
    ["localStorage access throws", { unavailable: true }],
    ["setItem throws", { write: true }],
  ] as const) {
    it(name, () => {
      installStorage(failure);
      expect(setBestIfHigher(30, { mode: "one", best: 20 })).toBe(30);
      expect(() => setInputMode("touch")).not.toThrow();
      expect(data.size).toBe(0);
    });
  }
});
