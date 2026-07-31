import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, applyCommand, assertDefinition, assertSupported, EngineError } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import duneDef from "../fixtures/dune-imperium-mini/definition.json";
import duneReplay from "../fixtures/dune-imperium-mini/replay.json";

const dune = assertDefinition(duneDef) as GameDefinition;
const goldenCommands = duneReplay.commands as Command[];
const send = (to: string): Command => ({ type: "place", to });

describe("dune-imperium-mini — E.workerPlace (the space is taken until the agents come home)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(dune)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(dune, goldenCommands)).toEqual(duneReplay.snapshots);
  });

  it("blocks the space it occupies", () => {
    const init = createInitialState(dune);
    expect(legalMoves(dune, init).map((m) => m.to)).toEqual(["council", "garrison", "spice"]);

    const afterA = applyCommand(dune, init, send("council"));
    expect(legalMoves(dune, afterA).map((m) => m.to)).toEqual(["garrison", "spice"]);
    expect(() => applyCommand(dune, afterA, send("council"))).toThrow(EngineError);
  });

  it("pays what the space is worth, to whoever stands on it", () => {
    const [afterA, afterB] = replay(dune, [send("council"), send("spice")]);
    expect(afterA.points).toEqual({ A: 2, B: 0 });
    expect(afterB.points).toEqual({ A: 2, B: 1 });
  });

  it("recalls the agents at the round boundary, freeing the spaces", () => {
    const [afterA, afterB] = replay(dune, [send("council"), send("spice")]);
    expect(afterA.pieces).toEqual({ a1: "council", b1: null }); // round still open
    expect(afterB.pieces).toEqual({ a1: null, b1: null }); // wrap: both home
    expect(legalMoves(dune, afterB).map((m) => m.to)).toEqual(["council", "garrison", "spice"]);
  });

  it("is what keeps the game going: without recall the agents never return (regression)", () => {
    const noRecall = { ...dune, recall: undefined } as GameDefinition;
    const afterRound = replay(noRecall, [send("council"), send("spice")]).at(-1)!;
    expect(afterRound.pieces).toEqual({ a1: "council", b1: "spice" }); // still deployed
    // A has one agent and it is on the board, so A has nothing left to place — the
    // round-boundary recall is the only thing that gives a player their turn back.
    expect(legalMoves(noRecall, afterRound)).toEqual([]);
  });

  it("scores without growing a resource ledger the game never had (regression)", () => {
    // The node effects here only score; a game with no resourceTypes must stay that way.
    expect(replay(dune, [send("council")]).at(-1)!.resources).toBeUndefined();
  });
});
