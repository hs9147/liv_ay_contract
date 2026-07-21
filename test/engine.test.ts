import { describe, it, expect } from "vitest";
import {
  applyCommand,
  createInitialState,
  legalMoves,
  noLegalMoves,
  replay,
  EngineError,
  assertDefinition,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import rawDefinition from "../fixtures/well-gonu/definition.json";
import rawReplay from "../fixtures/well-gonu/replay.json";

const def = assertDefinition(rawDefinition) as GameDefinition;
const commands = rawReplay.commands as Command[];
const snapshots = rawReplay.snapshots;

describe("reference engine — well-gonu", () => {
  it("builds the initial state from the definition", () => {
    expect(createInitialState(def)).toEqual({
      status: "playing",
      winner: null,
      turnIndex: 0,
      pieces: { a1: "TL", a2: "TR", b1: "BL", b2: "BR" },
    });
  });

  it("enumerates only the single legal opening move", () => {
    expect(legalMoves(def, createInitialState(def))).toEqual([
      { rule: "slide-adjacent-empty", piece: "a1", to: "W" },
    ]);
  });

  it("matches the Golden Replay snapshots exactly", () => {
    expect(replay(def, commands)).toEqual(snapshots);
  });

  it("is deterministic — same commands yield identical state", () => {
    expect(replay(def, commands)).toEqual(replay(def, commands));
  });

  it("ends with the trapped active player losing (noLegalMoves)", () => {
    const final = replay(def, commands).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("B");
    expect(noLegalMoves(def, final, "A")).toBe(true);
  });

  it("rejects an illegal move", () => {
    const s0 = createInitialState(def);
    expect(() => applyCommand(def, s0, { type: "move", piece: "a2", to: "BR" })).toThrow(EngineError);
  });

  it("rejects moving after the game has ended", () => {
    const final = replay(def, commands).at(-1)!;
    expect(() => applyCommand(def, final, { type: "move", piece: "b1", to: "BL" })).toThrow(/GAME_ENDED/);
  });

  it("rejects moving an opponent's piece", () => {
    const s0 = createInitialState(def);
    expect(() => applyCommand(def, s0, { type: "move", piece: "b1", to: "TL" })).toThrow(/NOT_YOUR_PIECE/);
  });
});
