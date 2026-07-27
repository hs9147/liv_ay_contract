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
import leaderDef from "../fixtures/avalon-leader-mini/definition.json";
import leaderReplay from "../fixtures/avalon-leader-mini/replay.json";

const leader = assertDefinition(leaderDef) as GameDefinition;

describe("avalon-leader-mini — E.propose + E.approve (Tier 3 leader/proposal phase)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(leader)).not.toThrow();
  });

  it("only the current leader may propose, offering every 2-of-3 combination", () => {
    const s0 = createInitialState(leader);
    expect(legalMovesFor(leader, s0, "V1")).toEqual([
      { rule: "propose", voter: "V1", team: ["V1", "V2"] },
      { rule: "propose", voter: "V1", team: ["V1", "M"] },
      { rule: "propose", voter: "V1", team: ["V2", "M"] },
    ]);
    expect(legalMovesFor(leader, s0, "V2")).toEqual([]); // not the leader yet
  });

  it("matches the Golden Replay (Minion excluded from both quests, Good wins at round 2)", () => {
    expect(replay(leader, leaderReplay.commands as Command[])).toEqual(leaderReplay.snapshots);
  });

  it("questVote is unavailable to a player left off the proposed team", () => {
    const afterApproval = replay(leader, (leaderReplay.commands as Command[]).slice(0, 4)).at(-1)!;
    expect(afterApproval.phase).toBe("quest");
    expect(afterApproval.proposedTeam).toEqual(["V1", "V2"]);
    expect(legalMovesFor(leader, afterApproval, "M")).toEqual([]);
  });

  it("a rejected proposal rotates leadership and grows the rejection streak without touching teamScore", () => {
    const s0 = createInitialState(leader);
    const s1 = applyCommand(leader, s0, { type: "propose", leader: "V1", team: ["V1", "M"] });
    const s2 = applyCommand(leader, s1, { type: "approve", voter: "V1", choice: "reject" });
    const s3 = applyCommand(leader, s2, { type: "approve", voter: "V2", choice: "reject" });
    const final = applyCommand(leader, s3, { type: "approve", voter: "M", choice: "approve" });
    expect(final.status).toBe("playing");
    expect(final.phase).toBe("propose");
    expect(final.proposedTeam).toBeUndefined();
    expect(final.leaderIndex).toBe(1); // rotated from V1 to V2
    expect(final.rejectionStreak).toBe(1);
    expect(final.teamScore).toEqual({});
  });

  it("Evil wins outright once the rejection streak reaches maxRejections", () => {
    let s = createInitialState(leader);
    for (let i = 0; i < 3; i++) {
      const leaderPlayer = leader.turn.order[s.leaderIndex ?? 0];
      s = applyCommand(leader, s, { type: "propose", leader: leaderPlayer, team: ["V1", "V2"] });
      for (const voter of leader.players) {
        s = applyCommand(leader, s, { type: "approve", voter, choice: "reject" });
      }
    }
    expect(s.status).toBe("ended");
    expect(s.winner).toBe("evil");
    expect(s.rejectionStreak).toBe(3);
  });
});
