import { describe, it, expect } from "vitest";
import { replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import azDef from "../fixtures/azul-mini/definition.json";
import azReplay from "../fixtures/azul-mini/replay.json";

const azul = assertDefinition(azDef) as GameDefinition;
const goldenCommands = azReplay.commands as Command[];

describe("azul-mini — J.objectivePoints (end-game scoring)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(azul)).not.toThrow();
  });

  it("matches the Golden Replay (A completes a line and wins on the closing bonus)", () => {
    expect(replay(azul, goldenCommands)).toEqual(azReplay.snapshots);
  });

  it("awards objective points only at the end, never during play", () => {
    const states = replay(azul, goldenCommands);
    // A's line is complete from snapshot 5 onward, yet nothing is paid until the game ends.
    for (const s of states.slice(0, -1)) expect(s.points).toEqual({ A: 0, B: 0 });
    expect(states.at(-1)!.points).toEqual({ A: 5, B: 0 });
  });

  it("pays every player who satisfies the objective, not just the winner", () => {
    // Both sides complete a line: A the top row, B the middle row. Each is paid 5,
    // so the totals tie and mostPointsWins declares no winner.
    const cmds: Command[] = [
      { type: "place", to: "r0c0" }, // A
      { type: "place", to: "r1c0" }, // B
      { type: "place", to: "r0c1" }, // A
      { type: "place", to: "r1c1" }, // B
      { type: "place", to: "r0c2" }, // A — top row complete
      { type: "place", to: "r1c2" }, // B — middle row complete
      { type: "place", to: "r2c0" }, // A
      { type: "place", to: "r2c1" }, // B
    ];
    const final = replay(azul, cmds).at(-1)!;
    expect(final.points).toEqual({ A: 5, B: 5 });
    expect(final.winner).toBeNull();
  });

  it("pays nothing when nobody satisfies the objective", () => {
    // Neither side ever gets three in a line.
    const cmds: Command[] = [
      { type: "place", to: "r0c0" }, // A
      { type: "place", to: "r0c1" }, // B
      { type: "place", to: "r0c2" }, // A
      { type: "place", to: "r1c0" }, // B
      { type: "place", to: "r1c1" }, // A
      { type: "place", to: "r1c2" }, // B
      { type: "place", to: "r2c1" }, // A
      { type: "place", to: "r2c0" }, // B
    ];
    const final = replay(azul, cmds).at(-1)!;
    expect(final.points).toEqual({ A: 0, B: 0 });
    expect(final.winner).toBeNull();
  });

  it("leaves games without objectives unaffected (regression)", () => {
    const noObjectives = { ...azul, objectives: undefined } as GameDefinition;
    const final = replay(noObjectives, goldenCommands).at(-1)!;
    expect(final.points).toEqual({ A: 0, B: 0 }); // A's completed line pays nothing now
    expect(final.winner).toBeNull();
  });
});
