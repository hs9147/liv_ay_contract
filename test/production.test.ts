import { describe, it, expect } from "vitest";
import { replay, createInitialState, applyCommand, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import tmDef from "../fixtures/terraforming-mars-mini/definition.json";
import tmReplay from "../fixtures/terraforming-mars-mini/replay.json";

const tm = assertDefinition(tmDef) as GameDefinition;
const goldenCommands = tmReplay.commands as Command[];

const invest: Command = { type: "gain", resource: "prod" };
const take: Command = { type: "gain", resource: "plant" };

describe("terraforming-mars-mini — I.production (output at the round boundary)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(tm)).not.toThrow();
  });

  it("matches the Golden Replay (the investor wins having spent no turn taking)", () => {
    expect(replay(tm, goldenCommands)).toEqual(tmReplay.snapshots);
  });

  it("pays each player their production when play wraps, and only then", () => {
    const [afterA, afterB] = replay(tm, [invest, take]);
    // A's first turn raises production; nothing is produced yet — the round is still open.
    expect(afterA.resources).toEqual({ A: { plant: 0, prod: 1 }, B: { plant: 0, prod: 0 } });
    // B's turn closes the round: A is paid 1 plant for its 1 production, B nothing for none.
    expect(afterB.resources).toEqual({ A: { plant: 1, prod: 1 }, B: { plant: 1, prod: 0 } });
  });

  it("creates output instead of drawing it from supply", () => {
    const [, afterB] = replay(tm, [invest, take]);
    // B's plant came out of supply (12 -> 11); A's came from production, which costs supply nothing.
    expect(afterB.supply).toEqual({ plant: 11, prod: 5 });
  });

  it("compounds, so investing overtakes taking", () => {
    const states = replay(tm, [invest, take, invest, take, invest, take]);
    const final = states.at(-1)!;
    // Same six turns: A took no plant at all and still holds twice as many.
    expect(final.resources).toEqual({ A: { plant: 6, prod: 3 }, B: { plant: 3, prod: 0 } });
  });

  it("leaves games without production unaffected (regression)", () => {
    const noProduction = { ...tm, production: undefined } as GameDefinition;
    const final = replay(noProduction, [invest, take, invest, take]).at(-1)!;
    expect(final.resources).toEqual({ A: { plant: 0, prod: 2 }, B: { plant: 2, prod: 0 } });
  });

  it("counts rounds for production games exactly as for round-limited ones", () => {
    const init = createInitialState(tm);
    expect(init.round).toBe(0);
    expect(applyCommand(tm, init, invest).round).toBe(0);
    expect(replay(tm, [invest, take]).at(-1)!.round).toBe(1);
  });
});
