import { describe, it, expect } from "vitest";
import {
  createInitialState,
  legalMovesFor,
  applyCommand,
  replay,
  view,
  assertDefinition,
  assertSupported,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import avalonDef from "../fixtures/avalon-mini/definition.json";
import avalonReplay from "../fixtures/avalon-mini/replay.json";

const avalon = assertDefinition(avalonDef) as GameDefinition;

describe("avalon-mini — E.questVote (secret ballot) + multi-round J.teamThreshold", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(avalon)).not.toThrow();
  });

  it("only the designated fail-team may vote fail; others must succeed", () => {
    const s0 = createInitialState(avalon);
    expect(legalMovesFor(avalon, s0, "V1")).toEqual([{ rule: "questVote", voter: "V1", to: "succeed" }]);
    expect(legalMovesFor(avalon, s0, "M")).toEqual([
      { rule: "questVote", voter: "M", to: "fail" },
      { rule: "questVote", voter: "M", to: "succeed" },
    ]);
  });

  it("matches the Golden Replay (two clean quests -> Good reaches threshold 2)", () => {
    expect(replay(avalon, avalonReplay.commands as Command[])).toEqual(avalonReplay.snapshots);
  });

  it("accumulates team score across multiple rounds (distinct from single-shot mafia resolution)", () => {
    const states = replay(avalon, avalonReplay.commands as Command[]);
    expect(states[2].round).toBe(1); // after round 1 resolves
    expect(states[2].teamScore).toEqual({ good: 1 });
    expect(states.at(-1)!.round).toBe(2);
  });

  it("Evil wins immediately (threshold 1) the moment a single fail is cast", () => {
    const s0 = createInitialState(avalon);
    const s1 = applyCommand(avalon, s0, { type: "questVote", voter: "V1", choice: "succeed" });
    const s2 = applyCommand(avalon, s1, { type: "questVote", voter: "V2", choice: "succeed" });
    const final = applyCommand(avalon, s2, { type: "questVote", voter: "M", choice: "fail" });
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("evil");
    expect(final.teamScore).toEqual({ evil: 1 });
  });

  it("view() redacts other players' in-progress quest votes (secret ballot)", () => {
    const s0 = createInitialState(avalon);
    const s1 = applyCommand(avalon, s0, { type: "questVote", voter: "V1", choice: "succeed" });
    const asV2 = view(avalon, s1, "V2");
    expect(asV2.votes).toEqual({ V1: "hidden" });
    const asV1 = view(avalon, s1, "V1");
    expect(asV1.votes).toEqual({ V1: "succeed" }); // own vote stays visible
  });
});
