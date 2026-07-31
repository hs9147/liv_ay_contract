import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, applyCommand, assertDefinition, assertSupported, EngineError } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import tiDef from "../fixtures/twilight-imperium-mini/definition.json";
import tiReplay from "../fixtures/twilight-imperium-mini/replay.json";

const ti = assertDefinition(tiDef) as GameDefinition;
const buy = (card: string): Command => ({ type: "buy", card });

describe("twilight-imperium-mini — I.techTree + E.trade", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(ti)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(ti, tiReplay.commands as Command[])).toEqual(tiReplay.snapshots);
  });

  it("withholds a technology until its prerequisite is owned, affordable or not", () => {
    const init = createInitialState(ti);
    expect(init.resources!.A.influence).toBe(5); // more than the gravity drive costs
    expect(legalMoves(ti, init).map((m) => m.card)).toEqual(["antimassDeflectors"]);
    expect(() => applyCommand(ti, init, buy("gravityDrive"))).toThrow(EngineError);
  });

  it("offers it the moment the prerequisite is bought", () => {
    const afterFirst = replay(ti, [buy("antimassDeflectors")]).at(-1)!;
    expect(afterFirst.discard!.A).toEqual(["antimassDeflectors"]); // owned, in the researched pile
    // Still A's opponent to move, but the card is now in the market for whoever qualifies.
    const forA = replay(ti, tiReplay.commands.slice(0, 2) as Command[]).at(-1)!;
    expect(legalMoves(ti, forA).map((m) => m.card)).toContain("gravityDrive");
  });

  it("keeps the prerequisite personal: B cannot ride on A's research", () => {
    const afterFirst = replay(ti, [buy("antimassDeflectors")]).at(-1)!;
    // B has no antimass deflectors, so the only thing B can do is deal.
    expect(legalMoves(ti, afterFirst)).toEqual([
      { rule: "trade", with: "A", give: { commodity: 2 }, get: { influence: 1 } },
    ]);
  });

  it("moves both ledgers, in opposite directions", () => {
    const states = replay(ti, tiReplay.commands.slice(0, 2) as Command[]);
    const before = states[0];
    const after = states[1];
    expect(before.resources).toEqual({ A: { commodity: 0, influence: 4 }, B: { commodity: 4, influence: 0 } });
    expect(after.resources).toEqual({ A: { commodity: 2, influence: 3 }, B: { commodity: 2, influence: 1 } });
  });

  it("is not on offer when the partner cannot cover their side", () => {
    const broke = { ...ti, initialState: { resources: { A: { commodity: 0, influence: 0 }, B: { commodity: 4, influence: 0 } } } } as GameDefinition;
    const bToMove = { ...createInitialState(broke), turnIndex: 1 };
    // B can pay its own side, but A has no influence to hand back, so there is no deal.
    expect(legalMoves(broke, bToMove).filter((m) => m.rule === "trade")).toEqual([]);
    expect(() => applyCommand(broke, bToMove, { type: "trade", with: "A" })).toThrow(EngineError);
  });
});
