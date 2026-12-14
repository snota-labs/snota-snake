import { describe, expect, it } from "vitest";
import { keyAction, swipeDirection, swipeThresholdPx } from "../src/input";

describe("keyAction", () => {
  it("leaves Enter and Space on a focused control to the control", () => {
    for (const key of ["Enter", " "]) {
      expect(keyAction(key, { screen: "playing", mode: "two" }, true)).toBe(
        null,
      );
      expect(keyAction(key, { screen: "menu", mode: "one" }, true)).toBe(null);
    }
  });

  it("swallows Space during play without a command", () => {
    expect(keyAction(" ", { screen: "playing", mode: "one" })).toEqual({});
  });

  it("maps WASD to player 2 only in two-player mode", () => {
    expect(keyAction("w", { screen: "playing", mode: "two" })).toEqual({
      command: { kind: "direction", player: 1, direction: "up" },
    });
    expect(keyAction("w", { screen: "playing", mode: "one" })).toEqual({
      command: { kind: "direction", player: 0, direction: "up" },
    });
  });
});

describe("swipeDirection", () => {
  it("treats anything under the threshold on both axes as a tap", () => {
    const under = swipeThresholdPx - 1;
    expect(swipeDirection(under, -under)).toBe(null);
    expect(swipeDirection(swipeThresholdPx, 0)).toBe("right");
    expect(swipeDirection(-5, -swipeThresholdPx)).toBe("up");
  });
});
