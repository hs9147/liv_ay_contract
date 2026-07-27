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
import mafiaDef from "../fixtures/mafia-mini/definition.json";
import mafiaReplay from "../fixtures/mafia-mini/replay.json";

const mafia = assertDefinition(mafiaDef) as GameDefinition;

describe("mafia-mini — axis G (hidden roles) + D (simultaneous vote) + K/J (team victory)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(mafia)).not.toThrow();
  });

  it("assigns roles and living status to every player", () => {
    const s0 = createInitialState(mafia);
    expect(s0.roles).toEqual({ V1: "villager", V2: "villager", W: "wolf" });
    expect(s0.alive).toEqual({ V1: true, V2: true, W: true });
    expect(s0.votes).toEqual({});
  });

  it("each living player may vote for any other living player", () => {
    const s0 = createInitialState(mafia);
    expect(legalMovesFor(mafia, s0, "V1")).toEqual([
      { rule: "vote", voter: "V1", to: "V2" },
      { rule: "vote", voter: "V1", to: "W" },
    ]);
  });

  it("matches the Golden Replay (Good lynches the Wolf and wins)", () => {
    expect(replay(mafia, mafiaReplay.commands as Command[])).toEqual(mafiaReplay.snapshots);
  });

  it("does not resolve the round until every living player has voted", () => {
    const s0 = createInitialState(mafia);
    const afterOne = applyCommand(mafia, s0, { type: "vote", voter: "V1", target: "W" });
    expect(afterOne.status).toBe("playing");
    expect(afterOne.alive).toEqual({ V1: true, V2: true, W: true }); // nobody eliminated yet
    // V1 cannot vote a second time this round.
    expect(() => applyCommand(mafia, afterOne, { type: "vote", voter: "V1", target: "W" })).toThrow(/ILLEGAL_MOVE/);
  });

  it("Evil reaches parity and wins if a Villager is lynched instead", () => {
    const s0 = createInitialState(mafia);
    const s1 = applyCommand(mafia, s0, { type: "vote", voter: "V1", target: "V2" });
    const s2 = applyCommand(mafia, s1, { type: "vote", voter: "V2", target: "V1" });
    const final = applyCommand(mafia, s2, { type: "vote", voter: "W", target: "V1" });
    // V1 gets 2 votes (V2, W) vs V2 gets 1 (V1) -> V1 eliminated.
    expect(final.alive).toEqual({ V1: false, V2: true, W: true });
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("evil"); // 1 wolf alive >= 1 villager alive -> parity
  });

  it("view() reveals only the viewer's own role", () => {
    const s0 = createInitialState(mafia);
    const asV1 = view(mafia, s0, "V1");
    expect(asV1.roles).toEqual({ V1: "villager", V2: "hidden", W: "hidden" });
    const asW = view(mafia, s0, "W");
    expect(asW.roles).toEqual({ V1: "hidden", V2: "hidden", W: "wolf" });
  });
});
