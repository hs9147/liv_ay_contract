// Headless playout — one whole game, no client, the shape a world records
// (first-world remodel §5.2). The engine decides every rule; these tests pin what
// the playout itself owns: seating, the policy's determinism, the cutoff, and that
// a definition the Loader refuses never reaches the table.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

import { loadDefinition, parsePlayers, play, summarize, gameName } from "../tools/play";
import type { GameDefinition } from "../engine/index";

const ROOT = join(import.meta.dirname, "..");
const raw = (id: string) => JSON.parse(readFileSync(join(ROOT, "fixtures", id, "definition.json"), "utf8"));
const load = (id: string): GameDefinition => loadDefinition(raw(id));
const pair = parsePlayers("noe:노에,jin:진");

describe("play — a whole game from the offered moves alone", () => {
  it("is deterministic: the same seed plays the same game", () => {
    const pig = load("pig");
    const a = play(pig, { players: pair, seed: 3 });
    const b = play(pig, { players: pair, seed: 3 });
    expect(a).toEqual(b);
    // Pinned, not just repeated: the seed re-rolls pig's declared dice too.
    expect(a).toMatchObject({
      definition_id: "pig",
      seats: { noe: "A", jin: "B" },
      seed: 3,
      steps: 5,
      finished: true,
      ended_by: "terminal",
      winner: "noe",
      winners: ["noe"],
      scores: { noe: 6, jin: 5 },
      summary: "노에와 진이 피그를 한 판 했고 노에가 이겼다",
    });
    expect(a.log_tail).toHaveLength(5);
    expect(a.log_tail.at(-1)).toMatchObject({ step: 5, player: "noe", seat: "A" });
  });

  it("lets the seed change the game when the definition declares randomness", () => {
    const pig = load("pig");
    const games = [1, 2, 3, 4, 5, 6].map((seed) => JSON.stringify(play(pig, { players: pair, seed }).log_tail));
    expect(new Set(games).size).toBeGreaterThan(1);
  });

  it("defaults the seed to the definition's own rngSeed", () => {
    expect(play(load("pig"), { players: pair }).seed).toBe(42);
  });

  it("plays a full game of checkers to an end with the `first` policy", () => {
    const r = play(load("checkers"), { players: pair, policy: "first" });
    expect(r.finished).toBe(true);
    expect(r.winners).toHaveLength(1);
    expect(r).toEqual(play(load("checkers"), { players: pair, policy: "first" }));
  });

  it("stops at max-steps and says so", () => {
    const r = play(load("chess"), { players: pair, seed: 1, maxSteps: 10 });
    expect(r).toMatchObject({ steps: 10, finished: false, ended_by: "max-steps", winner: null, winners: [] });
    expect(r.summary).toBe("노에와 진이 체스를 한 판 하다가 끝을 보지 못하고 그만뒀다");
    expect(r.log_tail.map((a) => a.step)).toEqual([6, 7, 8, 9, 10]);
  });

  it("calls a sequential seat with nothing to play stuck, not a move to try", () => {
    // stratego-mini, seed 7: B's scout is boxed in and the bomb cannot move, and the
    // definition declares neither `pass` nor `noLegalMoves`. playableMoves offers
    // nothing (it no longer falls back to A's moves, which the engine refused).
    const r = play(load("stratego-mini"), { players: pair, seed: 7 });
    expect(r).toMatchObject({ finished: false, ended_by: "stuck", winner: null });
  });

  it("names the members of a winning team, read from the dealt roles", () => {
    const trio = parsePlayers("noe:노에,jin:진,haru:하루");
    const r = play(load("avalon-mini"), { players: trio, seed: 7 });
    expect(r.finished).toBe(true);
    expect(r.winner).toMatch(/good|evil/);
    expect(r.winners.length).toBeGreaterThan(0);
    expect(r.scores).toBeDefined();
  });

  it("treats a cooperative win as the whole table's", () => {
    const r = play(load("hanabi-mini"), { players: pair, policy: "first" });
    if (r.winner !== null) {
      expect(r.winners).toEqual(["noe", "jin"]);
      expect(r.summary).toContain("다 함께 이겼다");
    }
  });
});

describe("play — what never reaches the table", () => {
  it("rejects a definition that fails the schema", () => {
    const broken = raw("pig");
    delete broken.winConditions;
    expect(() => loadDefinition(broken)).toThrow(/Invalid Game Definition/);
  });

  it("rejects a definition whose references do not resolve", () => {
    const broken = raw("tic-tac-toe");
    broken.turn.order = ["X", "Nobody"];
    expect(() => loadDefinition(broken)).toThrow(/turn\.order\[1\]: "Nobody" does not name a declared player/);
  });

  it("rejects a move rule the engine does not know", () => {
    // The schema's rule enum catches it before the capability gate is reached;
    // the gate itself (deferred cells) is pinned in capabilities.test.ts.
    const broken = raw("pig");
    broken.moves[0].rule = "teleport";
    expect(() => loadDefinition(broken)).toThrow(/Invalid Game Definition/);
  });

  it("refuses a player count outside the definition's seats", () => {
    const pig = load("pig");
    expect(() => play(pig, { players: parsePlayers("noe") })).toThrow(/seats exactly 2 players/);
    expect(() => play(pig, { players: parsePlayers("noe,jin,haru") })).toThrow(/seats exactly 2 players/);
    expect(() => play(load("terraforming-mars-solo-mini"), { players: pair })).toThrow(/seats exactly 1 player /);
  });

  it("refuses the same person in two seats", () => {
    expect(() => play(load("pig"), { players: parsePlayers("noe,noe") })).toThrow(/seated twice/);
  });
});

describe("the sentence a world records", () => {
  it("picks particles by the final consonant", () => {
    const pig = load("pig");
    const p = (s: string) => parsePlayers(s);
    expect(summarize(pig, p("a:진,b:노에"), true, ["노에"])).toBe("진과 노에가 피그를 한 판 했고 노에가 이겼다");
    expect(summarize(pig, p("a:노에,b:하루,c:진"), true, [])).toBe("노에, 하루와 진이 피그를 한 판 했고 비겼다");
  });

  it("says a solo game as one person's", () => {
    const solo = load("terraforming-mars-solo-mini");
    expect(summarize(solo, parsePlayers("noe:노에"), true, [])).toBe("노에가 테라포밍 마스 솔로를 혼자 한 판 했고 졌다");
  });

  it("uses the everyday name, not the fixture's reduction markers", () => {
    expect(gameName(load("chess-castling-mini"))).toBe("체스");
    expect(gameName(load("splendor-mini"))).toBe("스플렌더");
  });
});

describe("play CLI", () => {
  const cli = (...args: string[]) =>
    spawnSync(join(ROOT, "node_modules", ".bin", "vite-node"), [join(ROOT, "tools", "play-cli.ts"), ...args], {
      cwd: ROOT,
      encoding: "utf8",
    });

  it("prints the result as JSON", () => {
    const r = cli("fixtures/pig/definition.json", "--players", "noe:노에,jin:진", "--seed", "3", "--json");
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out).toEqual(play(load("pig"), { players: pair, seed: 3 }));
  });

  it("exits 2 with the reason when the seating is refused", () => {
    const r = cli("fixtures/pig/definition.json", "--players", "noe");
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/seats exactly 2 players/);
  });
});
