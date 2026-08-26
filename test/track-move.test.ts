import { describe, it, expect } from "vitest";
import {
  replay, createInitialState, legalMoves, applyCommand,
  assertDefinition, assertSupported, checkReferences, EngineError,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import raceDef from "../fixtures/roll-and-move-race/definition.json";
import raceReplay from "../fixtures/roll-and-move-race/replay.json";
import loopDef from "../fixtures/roll-and-move-loop/definition.json";
import loopReplay from "../fixtures/roll-and-move-loop/replay.json";

const race = assertDefinition(raceDef) as GameDefinition;
const loop = assertDefinition(loopDef) as GameDefinition;
const roll: Command = { type: "roll" };
const walk = (piece: string): Command => ({ type: "trackMove", piece });

describe("roll-and-move-race — E.trackMove (the die says how far)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(race)).not.toThrow();
    expect(checkReferences(race)).toEqual([]);
  });

  it("matches the Golden Replay", () => {
    expect(replay(race, raceReplay.commands as Command[])).toEqual(raceReplay.snapshots);
  });

  it("offers the roll first and the walk only once a distance is standing", () => {
    // The split is the cell: a roll puts a distance in pending and keeps the turn,
    // and only then does the pawn have somewhere to be.
    const init = createInitialState(race);
    expect(legalMoves(race, init)).toEqual([{ rule: "roll" }]);
    expect(() => applyCommand(race, init, walk("a1"))).toThrow(EngineError);

    const rolled = applyCommand(race, init, roll);
    expect(rolled.pending).toBe(1);
    expect(legalMoves(race, rolled)).toEqual([{ rule: "trackMove", piece: "a1", to: "n1" }]);
  });

  it("does not let a race roll twice — the second roll would discard the first", () => {
    // Pig rolls again on top of a standing pending; that IS press-your-luck. A distance
    // waiting to be spent is the opposite: rolling again would silently lose it.
    const rolled = replay(race, [roll]).at(-1)!;
    expect(legalMoves(race, rolled).some((m) => m.rule === "roll")).toBe(false);
    expect(() => applyCommand(race, rolled, roll)).toThrow(EngineError);
  });

  it("has no bust: pressLuck false keeps every value, including a 1", () => {
    // Seed 42's first die IS a 1 — pig would lose the turn's pending and pass here.
    const rolled = replay(race, [roll]).at(-1)!;
    expect(rolled.pending).toBe(1);
    expect(rolled.turnIndex).toBe(0); // the roller still holds the turn
  });

  it("stops ON the finish when the die overshoots, rather than refusing to move", () => {
    // n0..n10 with one pawn: walking from n8 with a 4 would land past the end. Refusing
    // it would deadlock the race exactly when a pawn is closest to winning.
    const near = { ...createInitialState(race), pieces: { a1: "n8", b1: "n0" }, pending: 4 };
    expect(legalMoves(race, near)).toContainEqual({ rule: "trackMove", piece: "a1", to: "n10" });
  });

  it("ends when a pawn reaches the goal node — the primitive read off a nodeGraph", () => {
    const final = replay(race, raceReplay.commands as Command[]).at(-1)!;
    expect(final.pieces.a1).toBe("n10");
    expect(final).toMatchObject({ status: "ended", winner: "A" });
  });

  it("rejects a goal node the board does not have", () => {
    // A goal that cannot be reached has no symptom: the race just never ends.
    const broken = { ...race, winConditions: [{ ...race.winConditions[0], params: { nodes: ["n99"] } }] };
    expect(checkReferences(broken as GameDefinition)).toEqual([
      { path: "winConditions[0].params.nodes[0]", value: "n99", expected: "a board node" },
    ]);
  });

  it("rejects a track laid over nodes the board does not have", () => {
    const broken = { ...race, track: { order: ["n0", "ghost"] } };
    expect(checkReferences(broken as GameDefinition)).toContainEqual({
      path: "track.order[1]", value: "ghost", expected: "a board node",
    });
  });
});

describe("roll-and-move-loop — a lap is a walk, and the space pays whoever lands", () => {
  it("validates and matches the Golden Replay", () => {
    expect(() => assertSupported(loop)).not.toThrow();
    expect(checkReferences(loop)).toEqual([]);
    expect(replay(loop, loopReplay.commands as Command[])).toEqual(loopReplay.snapshots);
  });

  it("offers the full lap when the die matches the loop length", () => {
    // The self-play replay deadlocked here before: six spaces, a 6, nowhere to go and
    // the roll already spent. On a loop, landing where you started is a lap.
    const lap = { ...createInitialState(loop), pieces: { a1: "s5", b1: "s0" }, pending: 6 };
    expect(legalMoves(loop, lap)).toContainEqual({ rule: "trackMove", piece: "a1", to: "s5" });
  });

  it("wraps past the last space instead of stopping on it", () => {
    const wrap = { ...createInitialState(loop), pieces: { a1: "s4", b1: "s0" }, pending: 3 };
    expect(legalMoves(loop, wrap)).toContainEqual({ rule: "trackMove", piece: "a1", to: "s1" });
  });

  it("pays the arriving pawn, and only it", () => {
    // A finishes the golden replay on zero: it never landed on s2 or s4. The reward
    // belongs to the space, not to the turn.
    const final = replay(loop, loopReplay.commands as Command[]).at(-1)!;
    expect(final.points).toEqual({ A: 0, B: 6 });
    expect(final).toMatchObject({ status: "ended", winner: "B" });
  });
});

describe("a rule that walks a track needs one", () => {
  it("rejects trackMove in a definition with no track", () => {
    // Symptomless at run time — and the exact shape the importer produced the first
    // time trackMove was in its vocabulary: roll offered, distance banked, no walk to
    // spend it on. Legal moves go empty and turn one deadlocks.
    const { track, ...trackless } = race;
    expect(checkReferences(trackless as GameDefinition)).toEqual([
      { path: "moves[1].rule", value: "trackMove", expected: "a walkable rule — the definition declares no track" },
    ]);
  });
});

describe("a goal the primitive cannot read", () => {
  it("rejects raceToGoal on a nodeGraph with no goal nodes", () => {
    // The first deployed importer run produced exactly this: params {n: 9} on a
    // nodeGraph. `n` means nothing to raceToGoal, so it falls back to a squareGrid far
    // rank, returns false forever, and the race never ends — with nothing saying why.
    const broken = {
      ...race,
      winConditions: [{ primitive: "raceToGoal", subject: "lastMoved", outcome: "subjectWins", params: { n: 9 } }],
    };
    expect(checkReferences(broken as GameDefinition)).toEqual([
      {
        path: "winConditions[0].primitive",
        value: "raceToGoal",
        expected:
          "a readable goal — the board is no squareGrid, so there is no far rank, and params.nodes is absent",
      },
    ]);
  });

  it("leaves a squareGrid race alone — the far rank IS the goal there", () => {
    const onGrid = {
      ...race,
      board: { type: "squareGrid", width: 4, height: 4 },
      track: { order: ["r0c0", "r1c0"] },
      pieces: [{ id: "a1", owner: "A", node: "r0c0" }],
      winConditions: [{ primitive: "raceToGoal", subject: "lastMoved", outcome: "subjectWins" }],
    };
    expect(checkReferences(onGrid as unknown as GameDefinition)).toEqual([]);
  });
});
