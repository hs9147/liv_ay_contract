import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, applyCommand, assertDefinition, assertSupported, EngineError } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import brassDef from "../fixtures/brass-mini/definition.json";
import brassReplay from "../fixtures/brass-mini/replay.json";

const brass = assertDefinition(brassDef) as GameDefinition;
const goldenCommands = brassReplay.commands as Command[];
const loan: Command = { type: "gain", resource: "coin" };

describe("brass-mini — I.cost (an action you cannot pay for is not offered)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(brass)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(brass, goldenCommands)).toEqual(brassReplay.snapshots);
  });

  it("withholds the rule until the mover can pay, then offers every target", () => {
    const init = createInitialState(brass);
    expect(legalMoves(brass, init)).toEqual([{ rule: "gain", resource: "coin" }]);
    expect(() => applyCommand(brass, init, { type: "place", to: "r0c0" })).toThrow(EngineError);

    // Two loans each; on A's third turn the price is met and all six cells open up.
    const afford = replay(brass, [loan, loan, loan, loan]).at(-1)!;
    const places = legalMoves(brass, afford).filter((m) => m.rule === "place");
    expect(places).toHaveLength(6);
    expect(places[0]).toEqual({ rule: "place", to: "r0c0", cost: { coin: 2 } });
  });

  it("charges the mover and returns the cost to supply", () => {
    const states = replay(brass, [loan, loan, loan, loan, { type: "place", to: "r0c0" }]);
    const before = states.at(-2)!;
    const after = states.at(-1)!;
    expect(before.resources!.A).toEqual({ coin: 2 });
    expect(after.resources!.A).toEqual({ coin: 0 });
    expect(after.supply!.coin).toBe(before.supply!.coin + 2); // money circulates, it is not destroyed
    expect(after.resources!.B).toEqual(before.resources!.B); // and only the mover pays
  });

  it("prices the action, not the target: cost is independent of where you build", () => {
    const afford = replay(brass, [loan, loan, loan, loan]).at(-1)!;
    for (const m of legalMoves(brass, afford).filter((x) => x.rule === "place")) {
      expect(m.cost).toEqual({ coin: 2 });
    }
  });

  it("leaves free rules free (regression)", () => {
    // `loan` declares no cost, so its legal moves carry none and nothing is charged for it.
    const init = createInitialState(brass);
    expect(legalMoves(brass, init)[0].cost).toBeUndefined();
    expect(applyCommand(brass, init, loan).resources!.A).toEqual({ coin: 1 });
  });

  it("pays the network objective only for connected industries", () => {
    const final = replay(brass, goldenCommands).at(-1)!;
    // Both built twice; A's two industries are adjacent, B's are not.
    expect(final.points).toEqual({ A: 3, B: 0 });
    expect(final.winner).toBe("A");
  });
});
