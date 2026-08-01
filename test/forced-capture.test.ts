import { describe, it, expect } from "vitest";
import { replay, legalMovesFor, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import cfDef from "../fixtures/checkers-forced-mini/definition.json";
import cfReplay from "../fixtures/checkers-forced-mini/replay.json";

const checkers = assertDefinition(cfDef) as GameDefinition;
const after = (n: number) => replay(checkers, (cfReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;

describe("checkers-forced-mini — E.mandatoryCapture + E.chainCapture (the two-for-one shot)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(checkers)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(checkers, cfReplay.commands as Command[])).toEqual(cfReplay.snapshots);
  });

  it("gives B no legal way to decline the bait", () => {
    // Both quiet moves exist on the board; neither is legal while a capture is.
    expect(legalMovesFor(checkers, after(1), "B")).toEqual([
      { rule: "jump-capture", piece: "b1", to: "r1c1", captures: "bait", chain: true },
      { rule: "jump-capture", piece: "b2", to: "r1c3", captures: "bait", chain: true },
    ]);
  });

  it("is forced only by the flag — without mandatoryCapture the quiet moves return", () => {
    const { mandatoryCapture: _drop, ...rest } = checkers;
    const optional = rest as GameDefinition;
    const tos = legalMovesFor(optional, after(1), "B").map((m) => `${m.piece}>${m.to}`);
    expect(tos).toContain("b1>r2c4");
    expect(tos).toContain("b2>r2c0");
  });

  it("keeps the turn and pins it to the chaining piece", () => {
    const mid = after(3);
    expect(mid.turnIndex).toBe(0); // still A
    expect(mid.chained).toBe("hunter");
    expect(legalMovesFor(checkers, mid, "A")).toEqual([
      { rule: "jump-capture", piece: "hunter", to: "r4c0", captures: "b2", chain: true },
    ]);
  });

  it("does not keep the turn when the capture cannot continue", () => {
    // B's forced jump at command 2 captures but has no follow-up: turn passes, no pin.
    const handed = after(2);
    expect(handed.turnIndex).toBe(0); // A to move
    expect(handed.chained).toBeNull();
  });

  it("ends the chain in elimination", () => {
    const final = replay(checkers, cfReplay.commands as Command[]).at(-1)!;
    expect(final.pieces.b1).toBeNull();
    expect(final.pieces.b2).toBeNull();
    expect(final.chained).toBeNull();
    expect(final.winner).toBe("A");
  });
});
