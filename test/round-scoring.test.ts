import { describe, it, expect } from "vitest";
import { createInitialState, applyCommand, replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import sgDef from "../fixtures/sushi-go-mini/definition.json";
import sgReplay from "../fixtures/sushi-go-mini/replay.json";

const sushi = assertDefinition(sgDef) as GameDefinition;

describe("sushi-go-mini — D.round + J.roundLimit trigger + mostPointsWins resolution", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(sushi)).not.toThrow();
  });

  it("starts at round 0 with an empty points ledger", () => {
    const s0 = createInitialState(sushi);
    expect(s0.round).toBe(0);
    expect(s0.points).toEqual({ A: 0, B: 0 });
  });

  it("advances the round only when the turn order wraps, not per move", () => {
    const states = replay(sushi, sgReplay.commands as Command[]);
    // Two players => a round completes every second move.
    expect(states.map((s) => s.round)).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it("matches the Golden Replay (three rounds, then A wins on points)", () => {
    expect(replay(sushi, sgReplay.commands as Command[])).toEqual(sgReplay.snapshots);
  });

  it("ends by running out of rounds, not by reaching a threshold", () => {
    const final = replay(sushi, sgReplay.commands as Command[]).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.round).toBe(3);
    expect(final.winner).toBe("A");
    expect(final.points).toEqual({ A: 6, B: 3 });
    // B was never in danger of an early loss; the game simply stopped and was scored.
    const midway = replay(sushi, (sgReplay.commands as Command[]).slice(0, 4)).at(-1)!;
    expect(midway.status).toBe("playing");
  });

  it("declares no winner when the final totals tie", () => {
    // Same structure, but both sides score 2+1+0: mostPointsWins must not pick arbitrarily.
    const tied = {
      ...sushi,
      playerDecks: { A: ["nigiri", "dumpling", "wasabi"], B: ["nigiri", "dumpling", "wasabi"] },
    } as GameDefinition;
    const cmds: Command[] = [
      { type: "play", card: "nigiri" },
      { type: "play", card: "nigiri" },
      { type: "play", card: "dumpling" },
      { type: "play", card: "dumpling" },
      { type: "play", card: "wasabi" },
      { type: "play", card: "wasabi" },
    ];
    const final = replay(tied, cmds).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.points).toEqual({ A: 3, B: 3 });
    expect(final.winner).toBeNull();
  });

  it("leaves games without a round limit unaffected", () => {
    // Regression guard: round counting is opt-in via def.rounds. A game that never
    // declares it must not gain a round field or an unexpected ending.
    const noRounds = { ...sushi, rounds: undefined, winConditions: [
      { primitive: "threshold" as const, subject: "lastMoved", outcome: "subjectWins" as const, params: { n: 5 } },
    ] } as GameDefinition;
    const s1 = applyCommand(noRounds, createInitialState(noRounds), { type: "play", card: "nigiri" });
    expect(s1.round).toBeUndefined();
    expect(s1.status).toBe("playing");
  });
});
