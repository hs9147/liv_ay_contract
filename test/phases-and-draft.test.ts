import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, applyCommand, assertDefinition, assertSupported, EngineError } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import researchDef from "../fixtures/terraforming-mars-research-mini/definition.json";
import researchReplay from "../fixtures/terraforming-mars-research-mini/replay.json";
import draftDef from "../fixtures/terraforming-mars-draft-mini/definition.json";
import draftReplay from "../fixtures/terraforming-mars-draft-mini/replay.json";

const research = assertDefinition(researchDef) as GameDefinition;
const draft = assertDefinition(draftDef) as GameDefinition;
const buy = (card: string): Command => ({ type: "buy", card });
const play = (card: string): Command => ({ type: "play", card });

describe("terraforming-mars-research-mini — D.phase (what you may do depends on the step)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(research)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(research, researchReplay.commands as Command[])).toEqual(researchReplay.snapshots);
  });

  it("offers only the moves the current phase lists", () => {
    const init = createInitialState(research);
    expect(init.phaseIndex).toBe(0);
    expect(legalMoves(research, init).every((m) => m.rule === "buy")).toBe(true);
    expect(() => applyCommand(research, init, play("r1"))).toThrow(EngineError);

    const afterResearch = replay(research, [buy("r1"), buy("r2")]).at(-1)!;
    expect(afterResearch.phaseIndex).toBe(1);
    expect(legalMoves(research, afterResearch).every((m) => m.rule === "play")).toBe(true);
    expect(() => applyCommand(research, afterResearch, buy("r3"))).toThrow(EngineError);
  });

  it("advances a phase on each wrap and the round only when the phases run out", () => {
    const states = replay(research, [buy("r1"), buy("r2"), play("r1"), play("r2")]);
    expect(states.map((s) => s.phaseIndex)).toEqual([0, 1, 1, 0]);
  });

  it("keeps once-per-round effects once per round, not once per phase", () => {
    // Production is declared here only to prove the boundary: two phases, one payout.
    const withProduction = {
      ...research,
      resourceTypes: ["coin", "income"],
      production: [{ resource: "coin", from: "income" }],
    } as GameDefinition;
    const seeded = { ...createInitialState(withProduction), resources: { A: { coin: 0, income: 1 }, B: { coin: 0, income: 0 } } };
    let s = applyCommand(withProduction, seeded, buy("r1"));
    s = applyCommand(withProduction, s, buy("r2")); // phase wrap, not a round
    expect(s.resources!.A.coin).toBe(0);
    s = applyCommand(withProduction, s, play("r1"));
    s = applyCommand(withProduction, s, play("r2")); // now the round ends
    expect(s.resources!.A.coin).toBe(1);
  });
});

describe("terraforming-mars-draft-mini — E.draft (what you leave is what they get)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(draft)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(draft, draftReplay.commands as Command[])).toEqual(draftReplay.snapshots);
  });

  it("hands each player what the other declined", () => {
    const [afterA, afterB] = replay(draft, [play("solarPlant"), play("asteroid")]);
    expect(afterA.hand).toEqual({ A: ["toolshed"], B: ["asteroid", "microbes"] }); // mid-round, no rotation
    expect(afterB.hand).toEqual({ A: ["microbes"], B: ["toolshed"] }); // wrap: hands swapped seats
  });

  it("rotates by seats, not by swapping (regression)", () => {
    // With three seats a direction of 1 moves each hand one place along the order.
    const threeWay = {
      ...draft,
      players: ["A", "B", "C"],
      turn: { order: ["A", "B", "C"], mode: "sequential" as const },
      playerDecks: { A: ["solarPlant"], B: ["asteroid"], C: ["microbes"] },
      initialHandSize: 0,
    } as GameDefinition;
    const seeded = { ...createInitialState(threeWay), hand: { A: ["solarPlant"], B: ["asteroid"], C: ["microbes"] } };
    let s = applyCommand(threeWay, seeded, play("solarPlant"));
    s = applyCommand(threeWay, s, play("asteroid"));
    s = applyCommand(threeWay, s, play("microbes"));
    expect(s.hand).toEqual({ A: [], B: [], C: [] }); // all played, but keys stay in turn order
    expect(Object.keys(s.hand!)).toEqual(["A", "B", "C"]);
  });

  it("leaves games without passHands alone (regression)", () => {
    const noPass = { ...draft, passHands: undefined } as GameDefinition;
    const afterRound = replay(noPass, [play("solarPlant"), play("asteroid")]).at(-1)!;
    expect(afterRound.hand).toEqual({ A: ["toolshed"], B: ["microbes"] });
  });
});
