import { describe, it, expect } from "vitest";
import { applyCommand, createInitialState, legalMoves, replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import spDef from "../fixtures/splendor-mini/definition.json";
import spReplay from "../fixtures/splendor-mini/replay.json";

const sp = assertDefinition(spDef) as GameDefinition;

describe("splendor-mini — Tier 2 economy (resources, gain/buy, threshold)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(sp)).not.toThrow();
  });

  it("builds economy state (resources, points, market) with no board", () => {
    const s0 = createInitialState(sp);
    expect(s0.pieces).toEqual({});
    expect(s0.resources).toEqual({ A: { r: 0, g: 0 }, B: { r: 0, g: 0 } });
    expect(s0.points).toEqual({ A: 0, B: 0 });
    expect(s0.market).toEqual(["c3", "c4"]);
    expect(s0.deckPos).toBe(2);
  });

  it("opens with a gain of each in-supply resource and a buy of each affordable card", () => {
    const moves = legalMoves(sp, createInitialState(sp));
    // No resources yet -> no card affordable; both gems in supply -> two gains.
    expect(moves).toEqual([
      { rule: "gain", resource: "g" },
      { rule: "gain", resource: "r" },
    ]);
  });

  it("matches the Golden Replay exactly (gain, gain, buy -> threshold win)", () => {
    expect(replay(sp, spReplay.commands as Command[])).toEqual(spReplay.snapshots);
  });

  it("returns spent tokens to the supply and grants the card's bonus", () => {
    const final = replay(sp, spReplay.commands as Command[]).at(-1)!;
    expect(final.supply).toEqual({ r: 4, g: 3 }); // the red paid for c3 went back
    expect(final.bonuses!.A).toEqual({ r: 1, g: 0 });
    expect(final.market).toEqual(["c4", "c1"]); // c3 removed, deck refilled c1
  });

  it("a permanent bonus discounts a later purchase (engine-building)", () => {
    // After buying c3, A holds a red bonus; c1 (cost r:1) becomes free.
    const afterC3 = replay(sp, spReplay.commands as Command[]).at(-1)!;
    const playing = { ...afterC3, status: "playing" as const, winner: null, turnIndex: 0 };
    const buyC1 = applyCommand(sp, playing, { type: "buy", card: "c1" });
    expect(buyC1.resources!.A).toEqual({ r: 0, g: 0 }); // paid nothing (bonus covered it)
    expect(buyC1.points!.A).toBe(3);
  });

  it("rejects buying a card the player cannot afford", () => {
    expect(() => applyCommand(sp, createInitialState(sp), { type: "buy", card: "c3" })).toThrow(/ILLEGAL_MOVE/);
  });
});
