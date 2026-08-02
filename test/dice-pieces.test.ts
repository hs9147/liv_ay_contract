import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, assertDefinition, assertSupported, checkReferences } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import sgDef from "../fixtures/sagrada-mini/definition.json";
import sgReplay from "../fixtures/sagrada-mini/replay.json";

const sagrada = assertDefinition(sgDef) as GameDefinition;
const init = () => createInitialState(sagrada);
const tos = (state: GameState, player: string) =>
  legalMovesFor(sagrada, state, player).map((m) => m.to);

describe("sagrada-mini — B.die (a piece whose identity is rolled, not written)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(sagrada)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(sagrada, sgReplay.commands as Command[])).toEqual(sgReplay.snapshots);
  });

  it("rolls every die's kind from the seed — no piece is printed with one", () => {
    expect(sagrada.pieces!.every((p) => p.kind === undefined)).toBe(true);
    expect(init().kinds).toEqual({ a1: "2", a2: "4", a3: "2", b1: "4", b2: "6", b3: "2" });
  });

  it("is deterministic: the same seed rolls the same window twice", () => {
    expect(createInitialState(sagrada).kinds).toEqual(init().kinds);
  });

  it("offers the pattern cell only to the player who rolled its value", () => {
    // A rolled no six, so the top row is not merely a bad move for A — it is not
    // offered. B, holding one six, sees both cells.
    expect(tos(init(), "A")).toEqual(["r0c0", "r0c1", "r1c0", "r1c1"]);
    expect(tos(init(), "B")).toEqual(["r0c0", "r0c1", "r1c0", "r1c1", "r2c0", "r2c1"]);
  });

  it("places the die whose kind the rule demands, not merely the lowest reserve", () => {
    const six = legalMovesFor(sagrada, init(), "B").find((m) => m.to === "r2c0")!;
    expect(six.kind).toBe("6");
    // A opens, then B takes the pattern cell (A cannot: the rule is not offered).
    const after = replay(sagrada, [
      { type: "place", to: "r0c0" },
      { type: "place", to: "r2c0" },
    ] as Command[]).at(-1)!;
    // b1 is B's lowest reserve, but b2 is the six — the kind filter chose it.
    expect(after.pieces.b2).toBe("r2c0");
    expect(after.pieces.b1).toBeNull();
  });

  it("loses the game to values a player never rolled", () => {
    const final = replay(sagrada, sgReplay.commands as Command[]).at(-1)! as GameState;
    expect(final.winner).toBe("B");
    // A is beaten holding a die: the board still has two empty cells it may not use.
    expect(final.pieces.a3).toBeNull();
    expect(final.pieces.b3).toBeNull();
    expect(tos({ ...final, status: "playing" }, "A")).toEqual([]);
  });

  it("counts a rollable face as a real kind for referential integrity", () => {
    // No piece is printed as a "6", so the kind set must include what dice can roll —
    // the same ruling promotion forced for transformKind targets.
    expect(checkReferences(sagrada)).toEqual([]);
    const typo = JSON.parse(JSON.stringify(sgDef)) as GameDefinition;
    typo.moves[1].kind = "7"; // no face rolls a seven
    expect(checkReferences(typo)).toEqual([
      { path: "moves[1].kind", value: "7", expected: "a kind some piece has" },
    ]);
  });
});
