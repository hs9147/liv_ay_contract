import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import goDef from "../fixtures/go-mini/definition.json";
import goReplay from "../fixtures/go-mini/replay.json";

const go = assertDefinition(goDef) as GameDefinition;
const pass: Command = { type: "pass" };
const stone = (to: string): Command => ({ type: "place", to });

describe("go-mini — E.pass + D.priorityPass + J.majority", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(go)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(go, goReplay.commands as Command[])).toEqual(goReplay.snapshots);
  });

  it("always offers the choice not to act", () => {
    const init = createInitialState(go);
    expect(legalMoves(go, init)).toContainEqual({ rule: "pass" });
    expect(init.passStreak).toBe(0);
  });

  it("counts declines only while they run consecutively", () => {
    const states = replay(go, [pass, stone("r1c1"), pass, pass]);
    expect(states.map((s) => s.passStreak)).toEqual([1, 0, 1, 2]);
    // Only the run that reaches the player count ends it — the first decline did not.
    expect(states.map((s) => s.status)).toEqual(["playing", "playing", "playing", "ended"]);
  });

  it("ends when everyone declines in turn, with nothing else forcing it", () => {
    const [afterFirst, afterSecond] = replay(go, [pass, pass]);
    expect(afterFirst.status).toBe("playing");
    expect(afterSecond.status).toBe("ended");
    // The board is empty and there is no turn limit: the passes are the only trigger.
    expect(Object.values(afterSecond.pieces).every((n) => n === null)).toBe(true);
  });

  it("pays majority only for a strict lead", () => {
    // Two stones each: nobody has more, so the objective pays nobody and there is no winner.
    const drawn = replay(go, [stone("r0c0"), stone("r0c1"), stone("r1c0"), stone("r1c1"), pass, pass]).at(-1)!;
    expect(drawn.points).toEqual({ A: 0, B: 0 });
    expect(drawn.winner).toBeNull();
  });

  it("pays it to whoever holds more stones", () => {
    const final = replay(go, goReplay.commands as Command[]).at(-1)!;
    expect(final.points).toEqual({ A: 1, B: 0 });
    expect(final.winner).toBe("A");
  });
});
