import { describe, it, expect } from "vitest";
import {
  createInitialState,
  legalMovesFor,
  applyCommand,
  replay,
  assertDefinition,
  assertSupported,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import syDef from "../fixtures/scotland-yard-mini/definition.json";
import syReplay from "../fixtures/scotland-yard-mini/replay.json";

const sy = assertDefinition(syDef) as GameDefinition;

describe("scotland-yard-mini — K.variablePlayerPowers (per-player move rules)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(sy)).not.toThrow();
  });

  it("gives the two sides genuinely different action sets", () => {
    const s0 = createInitialState(sy);
    // Detective: one space only.
    expect(legalMovesFor(sy, s0, "D")).toEqual([{ rule: "step", piece: "det", to: "r0c1" }]);
    // Mr. X: up to two spaces, in both directions.
    expect(legalMovesFor(sy, s0, "X").map((m) => m.to)).toEqual(["r0c1", "r0c2", "r0c4", "r0c5"]);
  });

  it("denies each side the other's rule", () => {
    const s0 = createInitialState(sy);
    // The Detective cannot use Mr. X's two-space move...
    expect(() => applyCommand(sy, s0, { type: "move", piece: "det", to: "r0c2" })).toThrow(/ILLEGAL_MOVE/);
    // ...and Mr. X cannot capture, since his rule targets empty squares only.
    const adjacent = { ...s0, turnIndex: 1, pieces: { det: "r0c4", mrx: "r0c3" } };
    expect(legalMovesFor(sy, adjacent, "X").every((m) => m.captures === undefined)).toBe(true);
    expect(() => applyCommand(sy, adjacent, { type: "move", piece: "mrx", to: "r0c4" })).toThrow(/ILLEGAL_MOVE/);
  });

  it("matches the Golden Replay (Mr. X cornered and caught)", () => {
    expect(replay(sy, syReplay.commands as Command[])).toEqual(syReplay.snapshots);
    expect(replay(sy, syReplay.commands as Command[]).at(-1)!.winner).toBe("D");
  });

  it("lets Mr. X win by surviving the round limit instead", () => {
    // Same asymmetry, different play: Mr. X keeps his distance for three full rounds.
    const evade: Command[] = [
      { type: "move", piece: "det", to: "r0c1" },
      { type: "move", piece: "mrx", to: "r0c5" },
      { type: "move", piece: "det", to: "r0c2" },
      { type: "move", piece: "mrx", to: "r0c3" },
      { type: "move", piece: "det", to: "r0c1" },
      { type: "move", piece: "mrx", to: "r0c5" },
    ];
    const final = replay(sy, evade).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("X");
    expect(final.round).toBe(3);
    expect(final.pieces.mrx).not.toBeNull(); // never caught
  });

  it("leaves unrestricted rules available to everyone (regression)", () => {
    // A rule without a `players` filter must stay open to whoever is acting —
    // the filter is opt-in, exactly like `kind`.
    const open = {
      ...sy,
      moves: [{ id: "anyStep", rule: "step" as const, params: sy.moves[0].params }],
    } as GameDefinition;
    const s0 = createInitialState(open);
    expect(legalMovesFor(open, s0, "D").length).toBeGreaterThan(0);
    expect(legalMovesFor(open, s0, "X").length).toBeGreaterThan(0);
  });
});
